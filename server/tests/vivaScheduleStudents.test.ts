import assert from "node:assert/strict";
import { test } from "node:test";
import { scheduleStudents, type ScheduleStudentsDeps } from "../src/viva/schedule/scheduleStudents.js";

type Transaction = Parameters<Parameters<ScheduleStudentsDeps["db"]["$transaction"]>[0]>[0];
type Assignment = NonNullable<Awaited<ReturnType<Transaction["assignment"]["findUnique"]>>>
  & { version: number; prepareAttempts: number; prepareStep: string; opensAt: Date };
type Participant = Awaited<ReturnType<Transaction["assignmentParticipant"]["findMany"]>>[number];
type GrantWrite = Parameters<Transaction["interviewAccessGrant"]["createMany"]>[0]["data"][number];
type Member = Awaited<ReturnType<Transaction["classroomMembership"]["findMany"]>>[number];

const now = new Date("2026-12-14T03:00:00Z");
const dueAt = new Date("2026-12-14T04:27:00Z");
const input = { assignmentId: "assignment" };
const publish = { ...input, publish: { version: 4, prepareAttempts: 0 } };

function member(userId: string, joinedAt = new Date("2026-12-01"), updatedAt = joinedAt): Member {
  return { userId, joinedAt, updatedAt };
}

function participant(studentId: string, assignedAt = new Date("2026-12-13")): Participant {
  return { id: `participant-${studentId}`, studentId, assignedAt, grants: [] };
}

function original(studentId: string): GrantWrite {
  return {
    participantId: `participant-${studentId}`, type: "ORIGINAL", maxAttempts: 1,
    slotStartsAt: new Date("2026-12-14T04:00:00Z"),
    opensAt: new Date("2026-12-14T03:55:00Z"), closesAt: new Date("2026-12-14T04:15:00Z"),
  };
}

function fixture(participants: Participant[], {
  members = participants.map(({ studentId }) => member(studentId)),
  assignment = {},
  grants = [],
}: { members?: Member[]; assignment?: Partial<Assignment>; grants?: GrantWrite[] } = {}) {
  let clock = now;
  let row: Assignment = {
    classroomId: "classroom",
    createdAt: new Date("2026-12-13"),
    opensAt: new Date("2026-12-13"),
    status: "DRAFT",
    prepareStatus: "PREPARING",
    prepareStep: "PUBLISH",
    prepareAttempts: 0,
    version: 4,
    interviewFrom: new Date("2026-12-13"),
    interviewTo: new Date("2026-12-14"),
    dailyStartMinute: null,
    dailyEndMinute: null,
    dueAt,
    publishedAt: null,
    ...assignment,
  };
  const transactions = { count: 0, beforeCommit: undefined as (() => void) | undefined };
  const writes: GrantWrite[] = [];
  const db: ScheduleStudentsDeps["db"] = {
    async $transaction(work, options) {
      assert.equal(options.isolationLevel, "Serializable");
      transactions.count++;
      const stagedRow = { ...row };
      const stagedParticipants = participants.slice();
      const stagedGrants: GrantWrite[] = [];
      const result = await work({
        assignment: {
          async findUnique({ where }) {
            assert.deepEqual(where, { id: input.assignmentId });
            return { ...stagedRow };
          },
          async updateMany({ where, data }) {
            assert.equal(where.id, input.assignmentId);
            if (where.status !== stagedRow.status || where.prepareStatus !== stagedRow.prepareStatus
              || where.prepareStep !== stagedRow.prepareStep || where.prepareAttempts !== stagedRow.prepareAttempts
              || where.version !== stagedRow.version) return { count: 0 };
            Object.assign(stagedRow, data);
            return { count: 1 };
          },
        },
        classroomMembership: {
          async findMany({ where }) {
            assert.deepEqual(where, { classroomId: "classroom", role: "STUDENT", status: "ACTIVE" });
            return members;
          },
        },
        assignmentParticipant: {
          async createMany({ data, skipDuplicates }) {
            assert.ok(skipDuplicates);
            for (const record of data) {
              assert.equal(record.assignmentId, input.assignmentId);
              assert.equal(record.status, "UPCOMING");
              assert.deepEqual(record.assignedAt, clock);
              stagedParticipants.push(participant(record.studentId, clock));
            }
            return { count: data.length };
          },
          async findMany({ where }) {
            assert.equal(where.assignmentId, input.assignmentId);
            const studentIds = typeof where.studentId === "object" ? where.studentId.in : undefined;
            return stagedParticipants.filter(({ studentId }) => !Array.isArray(studentIds) || studentIds.includes(studentId))
              .map(item => ({
                ...item,
                grants: [...item.grants, ...grants.filter(grant => grant.participantId === item.id)],
              }));
          },
        },
        interviewAccessGrant: {
          async createMany({ data }) {
            stagedGrants.push(...data);
            return { count: data.length };
          },
        },
      });
      transactions.beforeCommit?.();
      row = stagedRow;
      participants = stagedParticipants;
      grants.push(...stagedGrants);
      writes.push(...stagedGrants);
      return result;
    },
  };
  return {
    schedule: scheduleStudents({ db, now: () => clock }), writes, transactions, grants, members,
    get row() { return row; },
    get participants() { return participants; },
    setTime(time: Date) { clock = time; },
  };
}

function openGrant(studentId: string, opensAt: Date = now): GrantWrite {
  return { participantId: `participant-${studentId}`, type: "ORIGINAL", maxAttempts: 1, slotStartsAt: null, opensAt, closesAt: dueAt };
}

test("publishing opens exactly one grant per participant with no slot and a common deadline", async () => {
  const run = fixture([participant("ali"), participant("sara")], {
    members: [member("ali"), member("sara"), member("joined-during-prep", now)],
  });
  assert.deepEqual(await run.schedule(publish), { created: 3, skipped: 0 });
  assert.deepEqual(run.writes, [openGrant("ali"), openGrant("sara"), openGrant("joined-during-prep")]);
  assert.equal(run.row.status, "PUBLISHED");
  assert.equal(run.row.prepareStatus, "READY");
  assert.equal(run.row.prepareStep, "DONE");
  assert.deepEqual(run.row.publishedAt, now);
  assert.deepEqual(run.row.opensAt, now);

  assert.deepEqual(await run.schedule(publish), { created: 0, skipped: 0 });
  assert.deepEqual(await run.schedule(input), { created: 0, skipped: 3 });
  assert.equal(run.writes.length, 3);
});

test("late students are enrolled and can start from the moment they are added", async () => {
  const run = fixture([participant("ali")]);
  await run.schedule(publish);
  const late = new Date("2026-12-14T04:26:59.999Z");
  run.setTime(late);
  run.members.push(member("late", late));
  assert.deepEqual(await run.schedule(input), { created: 1, skipped: 1 });
  assert.deepEqual(run.participants.at(-1), participant("late", late));
  assert.deepEqual(run.writes.at(-1), openGrant("late", late));
  assert.deepEqual(await run.schedule(input), { created: 0, skipped: 2 });
});

test("existing original and retake slots are preserved during publication and reconciliation", async () => {
  const originals = [original("ali"), { ...original("revoked"), revokedAt: now }];
  const retake = { ...original("ali"), type: "RETAKE" as const };
  const existing = [...originals, retake];
  const run = fixture([participant("ali"), participant("revoked"), participant("new")], {
    assignment: { dailyStartMinute: 540, dailyEndMinute: 600 },
    grants: structuredClone(existing),
    members: [member("ali"), member("revoked"), member("new"), member("excluded")],
  });
  assert.deepEqual(await run.schedule(publish), { created: 1, skipped: 2 });
  run.members.push(member("restored", new Date("2026-12-01"), now));
  assert.deepEqual(await run.schedule(input), { created: 1, skipped: 3 });
  assert.deepEqual(run.grants, [...existing, openGrant("new"), openGrant("restored")]);
  assert.deepEqual(run.row.opensAt, new Date("2026-12-13"));
});

test("an uncommitted publication and an elapsed deadline admit no late students", async () => {
  const pending = fixture([], { members: [member("late", now)] });
  assert.deepEqual(await pending.schedule(input), { created: 0, skipped: 0 });
  assert.equal(pending.participants.length, 0);

  const closed = fixture([participant("ali")], { members: [member("ali"), member("late", dueAt)] });
  closed.setTime(dueAt);
  await closed.schedule(publish);
  assert.equal(closed.row.status, "PUBLISHED");
  assert.deepEqual(await closed.schedule(input), { created: 0, skipped: 0 });
  assert.deepEqual(closed.participants, [participant("ali")]);
  assert.deepEqual(closed.grants, []);
});

test("a serialization conflict rereads the winning transaction's grant before retrying", async () => {
  const run = fixture([participant("ali")], {
    assignment: { status: "PUBLISHED", prepareStatus: "READY", prepareStep: "DONE", publishedAt: now },
  });
  run.transactions.beforeCommit = () => {
    run.transactions.beforeCommit = undefined;
    run.grants.push(openGrant("ali"));
    throw Object.assign(new Error("Serialization conflict"), { code: "P2034" });
  };
  assert.deepEqual(await run.schedule(input), { created: 0, skipped: 1 });
  assert.equal(run.transactions.count, 2);
  assert.deepEqual(run.grants, [openGrant("ali")]);
  assert.deepEqual(run.writes, []);
});

test("a failed publication transaction rolls back both publication and grants", async () => {
  const run = fixture([participant("ali")]);
  run.transactions.beforeCommit = () => { throw new Error("Database write failed"); };
  await assert.rejects(run.schedule(publish), /Database write failed/);
  assert.equal(run.row.status, "DRAFT");
  assert.deepEqual(run.grants, []);
  run.transactions.beforeCommit = undefined;
  assert.deepEqual(await run.schedule(publish), { created: 1, skipped: 0 });
});

test("a stale preparation version cannot publish or write grants", async () => {
  const run = fixture([participant("ali")], { assignment: { version: 5 } });
  assert.deepEqual(await run.schedule(publish), { created: 0, skipped: 0 });
  assert.equal(run.row.status, "DRAFT");
  assert.deepEqual(run.grants, []);
});
