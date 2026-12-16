import test from "node:test";
import assert from "node:assert/strict";
import { fixtureId, prepareTestDatabase } from "./testDatabase.js";

const database = prepareTestDatabase();

test("concurrent Viva reservations share one attempt", { skip: database.ready ? false : database.reason }, async () => {
  const { prisma } = await import("../../src/lib/prisma.js");
  const { reserveAssignmentAttempt } = await import("../../src/services/attemptReservation.service.js");
  const teacherId = fixtureId();
  const studentId = fixtureId();
  const suffix = fixtureId();
  const now = new Date();
  const before = new Date(now.getTime() - 60_000);
  const after = new Date(now.getTime() + 30_000);
  let classroomId: string | undefined;

  try {
    await prisma.$queryRaw`SELECT 1`;
    await prisma.user.createMany({ data: [
      { id: teacherId, email: `teacher-${suffix}@fixture.invalid`, accountRole: "TEACHER" },
      { id: studentId, email: `student-${suffix}@fixture.invalid`, accountRole: "STUDENT" },
    ] });
    const classroom = await prisma.classroom.create({ data: { ownerId: teacherId, name: "Integration fixture", joinCodeHash: suffix, joinCodeLast4: "TEST", memberships: { create: [{ userId: teacherId, role: "TEACHER" }, { userId: studentId, role: "STUDENT" }] } } });
    classroomId = classroom.id;
    const assignment = await prisma.assignment.create({
      data: {
        classroomId, title: "Fixture assignment", instructions: "", status: "PUBLISHED",
        opensAt: before, dueAt: after, prepareStatus: "READY", prepareStep: "DONE",
      },
    });
    const participant = await prisma.assignmentParticipant.create({
      data: {
        assignmentId: assignment.id,
        studentId,
        grants: { create: { type: "ORIGINAL", slotStartsAt: now, opensAt: before, closesAt: after, maxAttempts: 1 } },
      },
    });

    const results = await Promise.all([reserveAssignmentAttempt(assignment.id, studentId, now), reserveAssignmentAttempt(assignment.id, studentId, now)]);
    assert.equal(results[0].attemptId, results[1].attemptId);
    assert.equal(await prisma.assignmentInterviewAttempt.count({ where: { participantId: participant.id } }), 1);
    const row = await prisma.assignmentInterviewAttempt.findUniqueOrThrow({ where: { id: results[0].attemptId } });
    assert.equal(row.attemptNumber, 1);
    assert.equal(row.slotConsumedAt, null);
    assert.equal(results[0].expiresInSeconds > 0 && results[0].expiresInSeconds <= 60, true);
  } finally {
    if (classroomId) await prisma.classroom.delete({ where: { id: classroomId } });
    await prisma.user.deleteMany({ where: { id: { in: [teacherId, studentId] } } });
    await prisma.$disconnect();
  }
});
