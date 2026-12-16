import test from "node:test";
import assert from "node:assert/strict";
import { fixtureId, prepareTestDatabase } from "./testDatabase.js";
const database = prepareTestDatabase();

test("classroom approval and membership authorization", { skip: database.ready ? false : database.reason }, async () => {
  const { prisma } = await import("../../src/lib/prisma.js");
  const classroomApi = await import("../../src/controllers/classroom.controller.js");
  const teacher = { id: fixtureId(), email: `${fixtureId()}@fixture.invalid`, accountRole: "TEACHER" };
  const student = { id: fixtureId(), email: `${fixtureId()}@fixture.invalid`, accountRole: "STUDENT" };
  const outsider = { id: fixtureId(), email: `${fixtureId()}@fixture.invalid`, accountRole: "STUDENT" };
  async function call(handler: Function, user: typeof teacher, params = {}, body = {}) {
    let status = 200; let response: any;
    await handler({ user, params, body, query: {} }, { status(value: number) { status = value; return this; }, json(value: unknown) { response = value; return this; } });
    return { status, body: response };
  }
  let classroomId: string | undefined;
  try {
    await prisma.user.createMany({ data: [teacher, student, outsider] as never });
    const created = await call(classroomApi.createClassroom, teacher, {}, { name: "Viva fixture" });
    assert.equal(created.status, 201); classroomId = created.body.data.id;
    const params = { classroomId };
    assert.equal((await call(classroomApi.getClassroom, outsider, params)).status, 404);
    const requested = await call(classroomApi.requestJoin, student, {}, { code: created.body.data.joinCode });
    assert.equal(requested.status, 201);
    assert.equal((await call(classroomApi.getClassroom, student, params)).status, 404);
    const approved = await call((req: any, res: any) => classroomApi.reviewJoinRequest(req, res, "APPROVED"), teacher, { requestId: requested.body.data.id });
    assert.equal(approved.status, 200);
    assert.equal((await call(classroomApi.getClassroom, student, params)).status, 200);
  } finally {
    if (classroomId) await prisma.classroom.delete({ where: { id: classroomId } });
    await prisma.user.deleteMany({ where: { id: { in: [teacher.id, student.id, outsider.id] } } });
    await prisma.$disconnect();
  }
});
