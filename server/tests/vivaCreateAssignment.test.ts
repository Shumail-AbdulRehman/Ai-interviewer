import assert from "node:assert/strict";
import { once } from "node:events";
import { before, test, type TestContext } from "node:test";
import express, { type RequestHandler } from "express";
import type { AuthRequest } from "../src/middlewares/auth.middleware.js";
import { createVivaAssignmentRouter } from "../src/routes/vivaAssignment.route.js";
import {
  createVivaAssignmentService, type VivaAssignmentDeps,
} from "../src/viva/assignments/createAssignment.js";
import { assignmentSummarySchema, prepareStatusSchema } from "../src/viva/contracts/dto.js";
import { VIVA_PREPARE_QUEUE } from "../src/viva/queues.js";
import { buildTopicGuide } from "./vivaFixtures.js";

let pdfUpload: RequestHandler;
let nextUserId = 0;

before(async () => {
  // The existing multipart middleware lives in a controller that initializes Prisma on import.
  process.env.DATABASE_URL ??= "postgresql://offline:offline@localhost:5432/offline";
  ({ assignmentPdfMiddleware: pdfUpload } = await import("../src/controllers/assignment.controller.js"));
});

type Transaction = Parameters<Parameters<VivaAssignmentDeps["db"]["$transaction"]>[0]>[0];
type Assignment = NonNullable<Awaited<ReturnType<Transaction["assignment"]["findUnique"]>>> & { prepareAttempts: number };
type CreateArgs = Parameters<VivaAssignmentDeps["db"]["assignment"]["create"]>[0];

const body = {
  title: "Hash tables",
  deadline: "2027-02-01T16:15:00+05:00",
};

function fixture() {
  const userId = `teacher-${++nextUserId}`;
  const actor = { assignmentId: "assignment", userId };
  const now = new Date("2026-12-11T09:00:00Z");
  let owner = true;
  let extractedText = "Explain how a hash table finds a key after a deletion. ".repeat(6);
  let failSend = false;
  let stageClaim = true;
  let assignment: Assignment = {
    id: actor.assignmentId,
    classroomId: "classroom",
    status: "DRAFT",
    version: 1,
    interviewFrom: new Date("2026-12-11"),
    prepareStatus: null,
    prepareStep: null,
    prepareError: null,
    prepareAttempts: 0,
    topicGuide: null,
    _count: { participants: 2 },
  };
  let activeAssets: { cloudinaryPublicId: string }[] = [];
  let written: CreateArgs["data"] | undefined;
  let pending = Promise.resolve();
  const events: string[] = [];
  const deletions: string[] = [];
  const jobs: Parameters<VivaAssignmentDeps["send"]>[] = [];
  const abandoned: string[] = [];

  function transaction(): Transaction {
    return {
      assignment: {
        async findUnique({ where }) {
          return where.id === assignment.id ? { ...assignment } : null;
        },
        async updateMany({ where, data }) {
          if (where.id !== assignment.id || where.status !== assignment.status || where.version !== assignment.version
            || where.prepareStatus !== assignment.prepareStatus) return { count: 0 };
          if (data.version) assignment.version++;
          if (typeof data.prepareStatus === "string") assignment.prepareStatus = data.prepareStatus;
          if (typeof data.prepareStep === "string") assignment.prepareStep = data.prepareStep;
          if (typeof data.prepareAttempts === "number") assignment.prepareAttempts = data.prepareAttempts;
          if (data.prepareError) assignment.prepareError = data.prepareError as Assignment["prepareError"];
          return { count: 1 };
        },
      },
      storedAsset: {
        async findMany({ where }) {
          assert.deepEqual(where, { assignmentId: assignment.id, ownerType: "ASSIGNMENT", mimeType: "application/pdf", deletedAt: null });
          return activeAssets;
        },
        async updateMany({ data }) {
          assert.equal(data.deletedAt, now);
          const count = activeAssets.length;
          activeAssets = [];
          return { count };
        },
        async create({ data }) {
          assert.equal(data.assignmentId, assignment.id);
          assert.equal(data.extractedText, extractedText.trim());
          activeAssets.push({ cloudinaryPublicId: data.cloudinaryPublicId });
        },
      },
      assetOperation: {
        async createMany({ data }) {
          assert.ok(data.every(operation => operation.kind === "DELETE"));
          deletions.push(...data.map(operation => operation.cloudinaryPublicId));
          return { count: data.length };
        },
        async updateMany({ where, data }) {
          assert.equal(where.id, "staged");
          assert.equal(data.status, "COMMITTED");
          return { count: stageClaim ? 1 : 0 };
        },
      },
    };
  }

  const deps: VivaAssignmentDeps = {
    db: {
      assignment: {
        ...transaction().assignment,
        async create({ data }) {
          written = data;
          return { id: assignment.id };
        },
      },
      classroomMembership: {
        async findMany(args) {
          assert.deepEqual(args.where, { classroomId: "classroom", role: "STUDENT", status: "ACTIVE" });
          return [{ userId: "one" }, { userId: "two" }];
        },
      },
      $transaction(work) {
        const run = pending.then(async () => {
          events.push("begin");
          const before = { ...assignment };
          const beforeAssets = activeAssets.slice();
          const beforeDeletions = deletions.length;
          try {
            const result = await work(transaction());
            events.push("commit");
            return result;
          } catch (error) {
            assignment = before;
            activeAssets = beforeAssets;
            deletions.length = beforeDeletions;
            throw error;
          }
        });
        pending = run.then(() => undefined, () => undefined);
        return run;
      },
    },
    async canTeach(classroomId, id) {
      return classroomId === "classroom" && id === userId && owner;
    },
    timezone: "Asia/Karachi",
    now: () => now,
    extractText: async () => extractedText,
    countPages: async () => {
      events.push("count pages");
      return 2;
    },
    async stageUpload(input) {
      assert.equal(input.mimeType, "application/pdf");
      assert.equal(input.filename, "questions.pdf");
      events.push("stage upload");
      return {
        asset: { publicId: "new.pdf", bytes: input.buffer.length, sha256: "hash", resourceType: "raw", deliveryType: "private" },
        operationId: "staged",
      };
    },
    async abandonUpload(id) { abandoned.push(id); },
    deletionOperation: ({ publicId, ownerType, ownerId }) => ({
      cloudinaryPublicId: publicId, ownerType, ownerId, kind: "DELETE", expiresAt: now, retryAt: now,
    }),
    async send(...args) {
      assert.equal(events.at(-1), "commit");
      assert.equal(assignment.prepareStatus, "PREPARING");
      events.push("send");
      jobs.push(args);
      if (failSend) throw new Error("Queue unavailable");
      return "job";
    },
  };

  return {
    deps, actor, events, deletions, abandoned, jobs,
    service: createVivaAssignmentService(deps),
    get assignment() { return assignment; },
    get written() { return written; },
    get activeAssets() { return activeAssets; },
    deny() { owner = false; },
    scan() { extractedText = ""; },
    addPdf() { activeAssets.push({ cloudinaryPublicId: "old.pdf" }); },
    failSending(value: boolean) { failSend = value; },
    expireStage() { stageClaim = false; },
  };
}

async function mount(t: TestContext, f: ReturnType<typeof fixture>, service = f.service) {
  const app = express();
  const auth: RequestHandler = (req: AuthRequest, _res, next) => {
    req.user = { id: f.actor.userId, accountRole: "TEACHER", onboardingRequired: false };
    next();
  };
  app.use(express.json());
  app.use("/api", createVivaAssignmentRouter({ auth, pdfUpload, service }));
  const server = app.listen(0, "127.0.0.1");
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  await once(server, "listening");
  const address = server.address();
  assert.ok(address && typeof address !== "string");
  return (path: string, init?: RequestInit) => fetch(`http://127.0.0.1:${address.port}/api${path}`, init);
}

const createPath = "/classrooms/classroom/viva-assignments";
const preparePath = "/viva-assignments/assignment/prepare";
const uploadPath = "/viva-assignments/assignment/pdf";
const post = { method: "POST" };

function postJson(value: unknown): RequestInit {
  return { ...post, headers: { "Content-Type": "application/json" }, body: JSON.stringify(value) };
}

function postPdf(): RequestInit {
  const form = new FormData();
  form.append("assignmentPdf", new Blob(["%PDF-1.7 fake"], { type: "application/pdf" }), "questions.pdf");
  return { ...post, body: form };
}

test("create accepts only a title and a future deadline and enrolls all approved students", async t => {
  const f = fixture();
  const request = await mount(t, f);
  const response = await request(createPath, postJson(body));
  assert.equal(response.status, 201);
  assert.deepEqual(assignmentSummarySchema.parse(await response.json()), {
    id: "assignment", classroomId: "classroom", title: body.title, interviewFrom: "2026-12-11", interviewTo: "2027-02-01",
    topicCount: 0, prepareStatus: null, done: 0, total: 2, missed: 0, median: null, state: "preparing",
  });
  assert.equal(f.written?.status, "DRAFT");
  assert.equal(f.written?.timezone, "Asia/Karachi");
  assert.equal(f.written?.minDurationMinutes, 5);
  assert.equal(f.written?.maxDurationMinutes, 10);
  assert.deepEqual(f.written?.dueAt, new Date("2027-02-01T11:15:00Z"));
  assert.equal(f.written?.dailyStartMinute ?? null, null);
  assert.equal(f.written?.dailyEndMinute ?? null, null);
  assert.deepEqual(f.written?.participants, { createMany: { data: [
    { studentId: "one", status: "UPCOMING" }, { studentId: "two", status: "UPCOMING" },
  ] } });
});

test("create rejects past and equal deadlines without writing a draft", async t => {
  const f = fixture();
  const request = await mount(t, f);
  for (const deadline of ["2026-12-11T13:59:59+05:00", "2026-12-11T14:00:00+05:00"]) {
    const response = await request(createPath, postJson({ ...body, deadline }));
    assert.equal(response.status, 409);
    assert.match((await response.json()).error, /deadline.*future/i);
  }
  assert.equal(f.written, undefined);
});

test("a non-owner receives 403 on all four endpoints", async t => {
  const f = fixture();
  f.deny();
  const request = await mount(t, f);
  for (const response of await Promise.all([
    request(createPath, postJson(body)), request(uploadPath, postPdf()), request(preparePath, post), request(preparePath),
  ])) {
    assert.equal(response.status, 403);
    assert.equal((await response.json()).code, "FORBIDDEN");
  }
  assert.equal(f.written, undefined);
  assert.deepEqual(f.events, []);
});

test("create rejects invalid request bodies before calling the service", async t => {
  const f = fixture();
  const request = await mount(t, f, {
    ...f.service,
    create: async () => assert.fail("Invalid input reached the service"),
  });
  const response = await request(createPath, postJson({ ...body, deadline: "2027-02-01" }));
  assert.equal(response.status, 400);
  assert.equal((await response.json()).code, "VALIDATION_ERROR");
});

test("create ignores legacy daily hours, first day and student selection", async t => {
  const f = fixture();
  const request = await mount(t, f);
  const response = await request(createPath, postJson({
    ...body, interviewFrom: "invalid", dailyStart: "not a time", dailyEnd: false, studentIds: ["outsider"],
  }));
  assert.equal(response.status, 201);
  assert.equal((await response.json()).total, 2);
  assert.deepEqual(f.written?.dueAt, new Date(body.deadline));
  assert.equal(f.written?.dailyStartMinute ?? null, null);
  assert.equal(f.written?.dailyEndMinute ?? null, null);
});

test("an older client can create an open window from its last interview day", async t => {
  const f = fixture();
  const request = await mount(t, f);
  const response = await request(createPath, postJson({
    title: body.title, interviewFrom: "2027-02-01", interviewTo: "2027-02-01",
    dailyStart: "09:00", dailyEnd: "09:01", studentIds: "all",
  }));
  assert.equal(response.status, 201);
  assert.deepEqual(f.written?.dueAt, new Date("2027-02-02T00:00:00Z"));
  assert.equal(f.written?.dailyStartMinute ?? null, null);
  assert.equal(f.written?.dailyEndMinute ?? null, null);
});

test("a scanned PDF returns 422 PDF_NO_TEXT without staging an upload", async t => {
  const f = fixture();
  f.scan();
  const request = await mount(t, f);
  const response = await request(uploadPath, postPdf());
  assert.equal(response.status, 422);
  assert.equal((await response.json()).code, "PDF_NO_TEXT");
  assert.deepEqual(f.events, []);
});

test("upload replaces the active PDF and schedules its deletion through the existing asset operations", async t => {
  const f = fixture();
  f.addPdf();
  const request = await mount(t, f);
  const response = await request(uploadPath, postPdf());
  assert.equal(response.status, 201);
  assert.deepEqual(await response.json(), { pages: 2, ok: true });
  assert.deepEqual(f.activeAssets, [{ cloudinaryPublicId: "new.pdf" }]);
  assert.deepEqual(f.deletions, ["old.pdf"]);
  assert.deepEqual(f.events, ["count pages", "stage upload", "begin", "commit"]);
});

test("an expired staged upload keeps the previous PDF and abandons the replacement", async () => {
  const f = fixture();
  f.addPdf();
  f.expireStage();
  await assert.rejects(f.service.uploadPdf(f.actor, {
    buffer: Buffer.from("%PDF-1.7 fake"),
    originalname: "questions.pdf",
  }), { code: "ASSIGNMENT_CHANGED" });
  assert.deepEqual(f.activeAssets, [{ cloudinaryPublicId: "old.pdf" }]);
  assert.deepEqual(f.deletions, []);
  assert.deepEqual(f.abandoned, ["staged"]);
});

test("prepare without a PDF returns 409 and queues nothing", async t => {
  const f = fixture();
  const request = await mount(t, f);
  const response = await request(preparePath, post);
  assert.equal(response.status, 409);
  assert.equal((await response.json()).code, "PDF_REQUIRED");
  assert.equal(f.assignment.prepareStatus, null);
  assert.deepEqual(f.jobs, []);
});

test("concurrent and repeated prepare requests enqueue exactly one job after commit", async t => {
  const f = fixture();
  f.addPdf();
  const request = await mount(t, f);
  const responses = await Promise.all([request(preparePath, post), request(preparePath, post)]);
  responses.push(await request(preparePath, post));
  for (const response of responses) {
    assert.equal(response.status, 202);
    const status = prepareStatusSchema.parse(await response.json());
    assert.equal(status.status, "PREPARING");
    assert.equal(status.step, "READ_PDF");
  }
  assert.deepEqual(f.jobs, [[VIVA_PREPARE_QUEUE, { assignmentId: "assignment" }]]);
});

test("retry resets attempts and errors while preserving the last step", async () => {
  const f = fixture();
  f.addPdf();
  Object.assign(f.assignment, { prepareStatus: "FAILED", prepareStep: "MAKE_AUDIO", prepareAttempts: 3, prepareError: {
    code: "TTS_FAILED", message: "Audio preparation failed.",
  } });
  const status = await f.service.startPrepare(f.actor);
  assert.equal(status.step, "MAKE_AUDIO");
  assert.equal(status.error, null);
  assert.equal(f.assignment.prepareAttempts, 0);
  assert.deepEqual(f.jobs, [[VIVA_PREPARE_QUEUE, { assignmentId: "assignment" }]]);
});

test("an enqueue failure leaves a retryable draft with the PDF intact", async t => {
  const f = fixture();
  f.addPdf();
  f.failSending(true);
  const request = await mount(t, f);
  const response = await request(preparePath, post);
  assert.equal(response.status, 503);
  assert.equal((await response.json()).code, "PREPARE_QUEUE_UNAVAILABLE");
  assert.equal(f.assignment.prepareStatus, "FAILED");
  assert.deepEqual(f.activeAssets, [{ cloudinaryPublicId: "old.pdf" }]);
  f.failSending(false);
  const retry = await request(preparePath, post);
  assert.equal(retry.status, 202);
  assert.equal((await retry.json()).status, "PREPARING");
});

test("GET prepare maps all six persisted steps onto five UI steps", async t => {
  const f = fixture();
  const request = await mount(t, f);
  const keys = ["READ_PDF", "BUILD_GUIDE", "MAKE_AUDIO", "SCHEDULE", "PUBLISH"] as const;
  const draft = prepareStatusSchema.parse(await (await request(preparePath)).json());
  assert.equal(draft.step, null);
  assert.ok(draft.steps.every(step => step.state === "todo"));

  for (const [index, step] of [...keys, "DONE" as const].entries()) {
    f.assignment.prepareStatus = step === "DONE" ? "READY" : "PREPARING";
    f.assignment.prepareStep = step;
    f.assignment.topicGuide = index >= 2 ? buildTopicGuide() : null;
    const response = await request(preparePath);
    assert.equal(response.status, 200);
    const status = prepareStatusSchema.parse(await response.json());
    assert.equal(status.step, step);
    assert.deepEqual(status.steps.map(item => item.key), keys);
    assert.deepEqual(status.steps.map(item => item.state), keys.map((_, i) =>
      i < index ? "done" : i === index ? "active" : "todo"));
    assert.deepEqual(status.steps.map(item => item.detail), [
      "Read the PDF", index >= 2 ? "Found 5 topics" : "Find topics", "Preparing the opening questions",
      "Schedule 2 students", step === "DONE" ? "Published" : "Publish",
    ]);
  }

  Object.assign(f.assignment, { prepareStatus: "FAILED", prepareStep: "SCHEDULE", prepareError: {
    code: "NOT_ENOUGH_TIME", message: "There are no slots left.", internal: "omit",
  } });
  const failed = prepareStatusSchema.parse(await (await request(preparePath)).json());
  assert.deepEqual(failed.error, { code: "NOT_ENOUGH_TIME", message: "There are no slots left." });
  assert.equal(failed.steps[3].state, "active");

  Object.assign(f.assignment, { prepareStatus: "PREPARING", prepareStep: "BUILD_GUIDE", prepareError: {
    code: "GUIDE_INVALID", message: "Could not generate a valid topic guide.",
    reason: "topics: The guide needs at least 3 topics.", internal: "omit",
  } });
  const retrying = prepareStatusSchema.parse(await (await request(preparePath)).json());
  assert.equal(retrying.studentCount, 2);
  assert.equal(retrying.classroomId, f.assignment.classroomId);
  assert.deepEqual(retrying.error, {
    code: "GUIDE_INVALID", message: "Could not generate a valid topic guide.",
    reason: "topics: The guide needs at least 3 topics.",
  });
});
