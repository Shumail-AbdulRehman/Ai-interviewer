import assert from "node:assert/strict";
import { once } from "node:events";
import { test } from "node:test";
import express, { type RequestHandler } from "express";
import type { AuthRequest } from "../src/middlewares/auth.middleware.js";
import { createTeacherResultsRouter } from "../src/routes/teacherResults.route.js";
import { classViewSchema, teacherHomeSchema, topicGuideViewSchema } from "../src/viva/contracts/dto.js";
import { buildClassView, type TeacherAssignmentRow, type TeacherParticipantRow } from "../src/viva/results/classView.js";
import {
  buildTeacherHome, createTeacherResultsService, TeacherResultsError, type TeacherResultsDeps,
} from "../src/viva/results/teacherHome.js";
import { buildTopicsView } from "../src/viva/results/topicsView.js";
import { buildMarkingResult, buildTopicGuide } from "./vivaFixtures.js";

const now = new Date("2026-12-11T12:00:00Z");
const slot = new Date("2026-12-11T13:00:00Z");
const guide = buildTopicGuide();
const closedSlot = {
  id: "original",
  type: "ORIGINAL",
  createdAt: new Date("2026-12-10T12:00:00Z"),
  opensAt: new Date("2026-12-11T10:55:00Z"),
  slotStartsAt: new Date("2026-12-11T11:00:00Z"),
  closesAt: new Date("2026-12-11T11:15:00Z"),
  revokedAt: null,
  maxAttempts: 1,
  attempts: [],
} satisfies TeacherParticipantRow["grants"][number];
const newSlot = {
  ...closedSlot,
  id: "retake",
  type: "RETAKE" as const,
  createdAt: now,
  opensAt: new Date("2026-12-11T12:55:00Z"),
  slotStartsAt: slot,
  closesAt: new Date("2026-12-11T13:15:00Z"),
};
const futureOriginal = { ...newSlot, id: "upcoming", type: "ORIGINAL" as const };

function participant(id: string, grants: TeacherParticipantRow["grants"] = []): TeacherParticipantRow {
  return { id, grants, student: { fullName: id, email: `${id}@example.test` } };
}

function completed(id: string, status: "READY" | "FAILED", reviewResolvedAt: Date | null = null): TeacherParticipantRow {
  return participant(id, [{
    ...closedSlot,
    attempts: [{
      id: `attempt-${id}`, attemptNumber: 1, status: "COMPLETED", startedAt: closedSlot.slotStartsAt, endedAt: closedSlot.closesAt,
      reservationExpiresAt: null, slotConsumedAt: closedSlot.slotStartsAt, slotRefundedAt: null,
      evaluation: {
        status, aiScore: status === "READY" ? 7 : null, teacherScore: null, needsReview: true, reviewResolvedAt,
        result: buildMarkingResult(),
      },
    }],
  }]);
}

function assignment(id: string, participants: TeacherParticipantRow[], prepareStatus: TeacherAssignmentRow["prepareStatus"] = "READY"): TeacherAssignmentRow {
  return {
    id, title: `Assignment ${id}`, classroomId: "cs",
    status: prepareStatus === "READY" ? "PUBLISHED" : "DRAFT",
    prepareStatus, guide: prepareStatus === "READY" ? guide : null,
    interviewFrom: new Date("2026-12-11"), interviewTo: new Date("2026-12-11"),
    dueAt: newSlot.closesAt, participants,
  };
}

test("an available legacy retake supersedes the original closed slot regardless of grant input order", () => {
  const row = assignment("running", [
    participant("Ada", [newSlot, closedSlot]),
    participant("Bilal", [closedSlot]),
  ]);
  const home = buildTeacherHome([row], slot);
  assert.deepEqual(home.attention, []);
  assert.equal(home.assignments[0].missed, 1);
  assert.equal(buildClassView(row, slot).students[0].status, "retake_open");

  const afterRetake = buildTeacherHome([row], newSlot.closesAt);
  assert.deepEqual(afterRetake.attention.map(({ kind, names }) => [kind, names]), [["missed_deadline", ["Ada", "Bilal"]]]);
});

test("orders attention globally and excludes resolved or non-ready reviews", () => {
  const result = teacherHomeSchema.parse(buildTeacherHome([
    assignment("ready", [participant("Chen", [futureOriginal])]),
    assignment("failed", [], "FAILED"),
    assignment("marked", [
      completed("Resolved", "READY", now),
      completed("Flagged", "READY"),
      completed("Failed", "FAILED"),
    ]),
    { ...assignment("missed", [participant("Missed", [closedSlot])]), dueAt: closedSlot.closesAt },
  ], now));
  assert.deepEqual(result.attention.map(({ kind, assignmentId, count, names }) => [kind, assignmentId, count, names]), [
    ["missed_deadline", "missed", 1, ["Missed"]],
    ["review", "marked", 1, ["Flagged"]],
    ["marking_failed", "marked", 1, ["Failed"]],
    ["prepare_failed", "failed", 1, []],
    ["ready", "ready", 1, []],
  ]);
  assert.equal(result.assignments[2].median, 7);
  assert.equal(result.assignments[2].done, 3);
});

test("ready attention disappears at the first slot start and failed and draft assignments expose their state", () => {
  const rows = [
    assignment("ready", [participant("Ada", [futureOriginal])]),
    assignment("draft", [], null),
    assignment("failed", [], "FAILED"),
  ];
  assert.deepEqual(buildTeacherHome(rows, now).assignments.map(({ state }) => state), ["scheduled", "preparing", "failed"]);
  const atStart = buildTeacherHome(rows, slot);
  assert.deepEqual(atStart.attention.map(({ kind }) => kind), ["prepare_failed"]);
  assert.equal(atStart.assignments[0].state, "running");
  assert.equal(buildTeacherHome(rows, newSlot.closesAt).assignments[0].state, "finished");
});

test("the loaders require both classroom ownership and teacher authorization before reading result data", async () => {
  const queries: string[] = [];
  const db = {
    classroom: {
      async findFirst({ where }: { where: { id: string; ownerId: string } }) {
        queries.push("owner");
        return where.id === "cs" && where.ownerId === "owner" ? { id: "cs" } : null;
      },
    },
    assignment: {
      async findUnique({ where, select }: { where: { id: string }; select: Record<string, unknown> }) {
        assert.equal(where.id, "test");
        assert.deepEqual(select, { classroomId: true });
        queries.push("assignment lookup");
        return { classroomId: "cs" };
      },
      async findMany() {
        assert.fail("Unauthorized requests must not load assignment data.");
      },
    },
  } as unknown as TeacherResultsDeps["db"];
  const service = createTeacherResultsService({
    db, now: () => now, timeZone: "Asia/Karachi",
    async canTeach(classroomId, userId) {
      assert.equal(classroomId, "cs");
      assert.equal(userId, "owner");
      queries.push("teacher membership");
      return false;
    },
  });
  const forbidden = { code: "FORBIDDEN" };
  await assert.rejects(service.getHome({ classroomId: "cs", userId: "other-teacher" }), forbidden);
  await assert.rejects(service.getClass({ assignmentId: "test", userId: "other-teacher" }), forbidden);
  await assert.rejects(service.getTopics({ assignmentId: "test", userId: "owner" }), forbidden);
  assert.deepEqual(queries, ["owner", "assignment lookup", "owner", "assignment lookup", "owner", "teacher membership"]);
});

test("the loaders aggregate the authorized assignment and use the current PDF filename", async () => {
  const row = assignment("test", [completed("Flagged", "READY")]);
  const record = { ...row, topicGuide: row.guide };
  const db = {
    classroom: { findFirst: async () => ({ id: "cs" }) },
    assignment: {
      async findMany({ where }: { where: object }) {
        assert.deepEqual(where, { classroomId: "cs", interviewFrom: { not: null }, interviewTo: { not: null } });
        return [record];
      },
      async findUnique({ where, select }: { where: { id: string; classroomId?: string }; select: Record<string, unknown> }) {
        assert.equal(where.id, "test");
        if (!where.classroomId) return { classroomId: "cs" };
        assert.equal(where.classroomId, "cs");
        if (!select.assets) return record;
        assert.deepEqual(select.assets, {
          where: { ownerType: "ASSIGNMENT", mimeType: "application/pdf", deletedAt: null },
          orderBy: [{ createdAt: "desc" }, { id: "desc" }],
          take: 1,
          select: { originalFilename: true },
        });
        return { topicGuide: record.topicGuide, assets: [{ originalFilename: "current.pdf" }] };
      },
    },
  } as unknown as TeacherResultsDeps["db"];
  const service = createTeacherResultsService({ db, now: () => now, timeZone: "Asia/Karachi", canTeach: async () => true });
  const actor = { userId: "owner", assignmentId: "test" };
  const home = await service.getHome({ userId: actor.userId, classroomId: "cs" });
  assert.equal(home.attention[0].kind, "review");
  assert.equal(home.assignments[0].median, 7);
  const classView = await service.getClass(actor);
  assert.equal(classView.topics[0].understood, 1);
  assert.equal(classView.students[0].attemptId, "attempt-Flagged");
  assert.deepEqual(await service.getTopics(actor), buildTopicsView(guide, "current.pdf"));
});

test("the router validates requests, forwards authenticated IDs, and exposes all three DTOs", async t => {
  const row = assignment("test", []);
  const expected = {
    home: buildTeacherHome([row], now),
    class: buildClassView(row, now),
    topics: buildTopicsView(guide, "hash-tables.pdf"),
  };
  const calls: string[] = [];
  const auth: RequestHandler = (req: AuthRequest, _res, next) => {
    if (req.headers.authorization === "Bearer fake") {
      req.user = { id: "teacher", accountRole: "TEACHER", onboardingRequired: false };
    }
    next();
  };
  const app = express();
  app.use("/api", createTeacherResultsRouter({ auth, service: {
    async getHome({ classroomId, userId }) {
      calls.push(`home:${classroomId}:${userId}`);
      return expected.home;
    },
    async getClass({ assignmentId, userId }) {
      calls.push(`class:${assignmentId}:${userId}`);
      if (assignmentId === "other") throw new TeacherResultsError("FORBIDDEN", "Classroom owner access required.");
      if (assignmentId === "missing") throw new TeacherResultsError("NOT_FOUND", "Viva assignment not found.");
      return expected.class;
    },
    async getTopics({ assignmentId, userId }) {
      calls.push(`topics:${assignmentId}:${userId}`);
      if (assignmentId === "pending") throw new TeacherResultsError("TOPICS_UNAVAILABLE", "Topics appear when preparation finishes.");
      return expected.topics;
    },
  } }));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address();
  assert.ok(address && typeof address === "object");
  const base = `http://127.0.0.1:${address.port}/api`;
  const get = (path: string) => fetch(base + path, { headers: { authorization: "Bearer fake" } });

  const unauthenticated = await fetch(base + "/teacher/home?classroomId=cs");
  assert.equal(unauthenticated.status, 401);
  assert.equal((await unauthenticated.json()).code, "UNAUTHORIZED");
  for (const path of ["/teacher/home", "/teacher/home?classroomId=cs&classroomId=other"]) {
    const badQuery = await get(path);
    assert.equal(badQuery.status, 400);
    assert.equal((await badQuery.json()).code, "VALIDATION_ERROR");
  }

  const home = await get("/teacher/home?classroomId=cs");
  assert.equal(home.status, 200);
  assert.deepEqual(teacherHomeSchema.parse(await home.json()), expected.home);
  const classView = await get("/viva-assignments/test/class");
  assert.equal(classView.status, 200);
  assert.deepEqual(classViewSchema.parse(await classView.json()), expected.class);
  const topics = await get("/viva-assignments/test/topics");
  assert.equal(topics.status, 200);
  assert.deepEqual(topicGuideViewSchema.parse(await topics.json()), expected.topics);

  for (const [path, status, code] of [
    ["/viva-assignments/other/class", 403, "FORBIDDEN"],
    ["/viva-assignments/missing/class", 404, "NOT_FOUND"],
    ["/viva-assignments/pending/topics", 409, "TOPICS_UNAVAILABLE"],
  ] as const) {
    const response = await get(path);
    assert.equal(response.status, status);
    assert.equal((await response.json()).code, code);
  }
  assert.deepEqual(calls, [
    "home:cs:teacher", "class:test:teacher", "topics:test:teacher",
    "class:other:teacher", "class:missing:teacher", "topics:pending:teacher",
  ]);
});
