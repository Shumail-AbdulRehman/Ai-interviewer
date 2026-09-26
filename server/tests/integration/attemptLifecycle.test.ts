import test from "node:test";
import assert from "node:assert/strict";
import { fixtureId, prepareTestDatabase } from "./testDatabase.js";

const database = prepareTestDatabase();

test("database attempt lifecycle: isolation, concurrent reservation, activation and completion", { skip: database.ready ? false : database.reason }, async t => {
  const { prisma } = await import("../../src/lib/prisma.js");
  const { reserveAssignmentAttempt } = await import("../../src/services/attemptReservation.service.js");
  const { activateAssignmentAttempt } = await import("../../src/services/attemptActivation.service.js");
  const { completeAssignmentAttempt, EVALUATION_EVENT } = await import("../../src/services/evaluationOutbox.service.js");
  const { getStudentAttempt } = await import("../../src/controllers/studentAttempt.controller.js");
  const { downloadAttemptSnapshotFile } = await import("../../src/controllers/result.controller.js");
  const teacherId = fixtureId();
  const otherTeacherId = fixtureId();
  const studentId = fixtureId();
  const outsiderId = fixtureId();
  const suffix = fixtureId();
  const now = new Date();
  const before = new Date(now.getTime() - 60_000);
  const after = new Date(now.getTime() + 60 * 60_000);
  let classroomId: string | undefined;

  try {
    await prisma.$queryRaw`SELECT 1`;
    await prisma.user.createMany({ data: [
      { id: teacherId, email: `teacher-${suffix}@fixture.invalid`, accountRole: "TEACHER" },
      { id: otherTeacherId, email: `other-teacher-${suffix}@fixture.invalid`, accountRole: "TEACHER" },
      { id: studentId, email: `student-${suffix}@fixture.invalid`, accountRole: "STUDENT" },
      { id: outsiderId, email: `outsider-${suffix}@fixture.invalid`, accountRole: "STUDENT" },
    ] });
    const classroom = await prisma.classroom.create({ data: { ownerId: teacherId, name: "Integration fixture", joinCodeHash: suffix, joinCodeLast4: "TEST", memberships: { create: [{ userId: teacherId, role: "TEACHER" }, { userId: studentId, role: "STUDENT" }] } } });
    classroomId = classroom.id;
    const assignment = await prisma.assignment.create({ data: { classroomId, title: "Fixture assignment", instructions: "Explain the solution.", status: "PUBLISHED", opensAt: before, dueAt: after, rubric: [{ criterion: "Reasoning", weight: 1 }], blueprint: { learningObjectives: [{ id: "objective-1" }] }, maxDurationMinutes: 10 } });
    await prisma.storedAsset.create({ data: { ownerType: "ASSIGNMENT", assignmentId: assignment.id, cloudinaryPublicId: `fixture/material/${suffix}`, originalFilename: "task.txt", mimeType: "text/plain", byteSize: 12, sha256: "a".repeat(64), extractedText: "Explain the task." } });
    const participant = await prisma.assignmentParticipant.create({
      data: {
        assignmentId: assignment.id,
        studentId,
        submission: { create: {
          status: "SUBMITTED",
          submittedAt: now,
          assets: { create: [{ ownerType: "SUBMISSION", cloudinaryPublicId: `fixture/solution/${suffix}`, originalFilename: "solution.ts", mimeType: "text/plain", byteSize: 18, sha256: "b".repeat(64), extractedText: "export const answer = 42;" }] },
        } },
        grants: { create: { type: "ORIGINAL", opensAt: before, closesAt: after, maxAttempts: 1 } },
      },
    });

    await t.test("two reservations produce one live attempt and one attempt number", async () => {
      const results = await Promise.all([reserveAssignmentAttempt(assignment.id, studentId), reserveAssignmentAttempt(assignment.id, studentId)]);
      assert.equal(results[0].attemptId, results[1].attemptId);
      assert.equal(await prisma.assignmentInterviewAttempt.count({ where: { participantId: participant.id } }), 1);
      const row = await prisma.assignmentInterviewAttempt.findUniqueOrThrow({ where: { id: results[0].attemptId } });
      assert.equal(row.attemptNumber, 1);
      assert.equal(row.slotConsumedAt, null);
      assert.equal(results[0].expiresInSeconds > 0 && results[0].expiresInSeconds <= 60, true);
    });

    const reserved = await reserveAssignmentAttempt(assignment.id, studentId);
    await t.test("cross account and removed membership cannot read an attempt", async () => {
      async function readAs(userId: string) {
        let code = 200;
        let body: unknown;
        await getStudentAttempt({ user: { id: userId, accountRole: "STUDENT" }, params: { attemptId: reserved.attemptId } } as never, { status(value: number) { code = value; return this; }, json(value: unknown) { body = value; return this; } } as never);
        return { code, body };
      }
      assert.equal((await readAs(outsiderId)).code, 404);
      const membership = await prisma.classroomMembership.findUniqueOrThrow({ where: { classroomId_userId: { classroomId: classroom.id, userId: studentId } } });
      await prisma.classroomMembership.update({ where: { id: membership.id }, data: { status: "REMOVED", removedAt: now } });
      assert.equal((await readAs(studentId)).code, 404);
      await prisma.classroomMembership.update({ where: { id: membership.id }, data: { status: "ACTIVE", removedAt: null } });
      assert.equal((await readAs(studentId)).code, 200);
    });

    const activation = await activateAssignmentAttempt({ attemptId: reserved.attemptId, studentId, ticket: reserved.ticket!, socketId: `fixture-socket-${suffix}` });
    await t.test("activation consumes one slot, locks solution and rejects reused ticket", async () => {
      assert.equal(activation.status, "IN_PROGRESS");
      const row = await prisma.assignmentInterviewAttempt.findUniqueOrThrow({ where: { id: reserved.attemptId } });
      assert.equal(row.slotConsumedAt instanceof Date, true);
      const submission = await prisma.assignmentSubmission.findUniqueOrThrow({ where: { participantId: participant.id } });
      assert.equal(submission.status, "LOCKED");
      await assert.rejects(activateAssignmentAttempt({ attemptId: reserved.attemptId, studentId, ticket: reserved.ticket!, socketId: `reused-${suffix}` }), { code: "TICKET_INVALID" });
    });

    await t.test("another teacher and a file outside the attempt snapshot receive no download URL", async () => {
      const submissionFile = await prisma.storedAsset.findFirstOrThrow({ where: { submission: { participantId: participant.id } } });
      const assignmentFile = await prisma.storedAsset.findFirstOrThrow({ where: { assignmentId: assignment.id } });
      async function downloadAs(userId: string, assetId: string) {
        let code = 200;
        let body: unknown;
        await downloadAttemptSnapshotFile({ user: { id: userId }, params: { attemptId: reserved.attemptId, assetId } } as never, { status(value: number) { code = value; return this; }, json(value: unknown) { body = value; return this; } } as never);
        return { code, body };
      }
      const foreignTeacher = await downloadAs(otherTeacherId, submissionFile.id);
      assert.equal(foreignTeacher.code, 403);
      assert.equal(JSON.stringify(foreignTeacher.body).includes("url"), false);
      const foreignFile = await downloadAs(teacherId, assignmentFile.id);
      assert.equal(foreignFile.code, 404);
      assert.equal(JSON.stringify(foreignFile.body).includes("url"), false);
    });

    await prisma.assignmentInterviewMessage.create({ data: { attemptId: reserved.attemptId, sequence: 1, role: "ASSISTANT", kind: "CLOSING", content: "Thank you.", audioPlayedAt: new Date() } });
    await prisma.assignmentInterviewAttempt.update({ where: { id: reserved.attemptId }, data: { status: "COMPLETING" } });
    await t.test("duplicate closing completion creates one evaluation and one durable outbox event", async () => {
      const results = await Promise.all([completeAssignmentAttempt(reserved.attemptId, activation.epoch, 1), completeAssignmentAttempt(reserved.attemptId, activation.epoch, 1)]);
      assert.deepEqual(results, [{ completed: true }, { completed: true }]);
      const row = await prisma.assignmentInterviewAttempt.findUniqueOrThrow({ where: { id: reserved.attemptId } });
      assert.equal(row.status, "COMPLETED");
      assert.equal(await prisma.interviewEvaluation.count({ where: { attemptId: reserved.attemptId } }), 1);
      assert.equal(await prisma.evaluationOutbox.count({ where: { attemptId: reserved.attemptId, generation: 1, eventType: EVALUATION_EVENT } }), 1);
      assert.equal((await prisma.assignmentParticipant.findUniqueOrThrow({ where: { id: participant.id } })).status, "COMPLETED");
    });
  } finally {
    if (classroomId) await prisma.classroom.delete({ where: { id: classroomId } });
    await prisma.user.deleteMany({ where: { id: { in: [teacherId, otherTeacherId, studentId, outsiderId] } } });
    await prisma.$disconnect();
  }
});
