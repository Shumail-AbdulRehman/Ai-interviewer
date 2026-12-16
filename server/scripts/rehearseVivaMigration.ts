/** Run ONLY against a new loopback viva_migration_test[_suffix] database.
 * Refuses existing databases and never drops data. Applies SQL directly, not Prisma bookkeeping.
 */
import "dotenv/config";
import assert from "node:assert/strict";
import { readdir, readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import path from "node:path";
import { randomUUID } from "node:crypto";
import { Client } from "pg";
const connection = process.env.MIGRATION_TEST_DATABASE_URL;
if (!connection) throw new Error("Set MIGRATION_TEST_DATABASE_URL to a NEW local viva_migration_test database.");
const target = new URL(connection), database = target.pathname.slice(1);
if (!["127.0.0.1", "localhost", "[::1]"].includes(target.hostname) || !/^viva_migration_test(?:_[a-z0-9]+)?$/.test(database)) throw new Error("Require loopback host and viva_migration_test database (optional suffix).");
for (const name of ["DATABASE_URL", "DIRECT_URL", "TEST_DATABASE_URL"]) if (process.env[name] && new URL(process.env[name]!).pathname === target.pathname) throw new Error(`Must not share ${name} database.`);
const maintenanceUrl = new URL(target); maintenanceUrl.pathname = "/postgres";
const maintenance = new Client({ connectionString: maintenanceUrl.toString() });
await maintenance.connect();
try {
  if ((await maintenance.query("SELECT 1 FROM pg_database WHERE datname = $1", [database])).rowCount) throw new Error("Refusing existing database. Choose a fresh suffixed database name.");
  await maintenance.query(`CREATE DATABASE "${database}"`);
} finally { await maintenance.end(); }
const client = new Client({ connectionString: target.toString() }); await client.connect();
const root = fileURLToPath(new URL("../prisma/migrations/", import.meta.url));
const guard = "20260925000000_viva_live_attempt_guard", phaseA = "20260926000000_viva_assessment_plan", phaseC = "20260926001000_archive_solution_system";
const sql = (name: string) => readFile(path.join(root, name, "migration.sql"), "utf8");
const quote = (name: string) => `"${name.replaceAll('"', '""')}"`;
async function insert(table: string, row: Record<string, unknown>) {
  const keys = Object.keys(row);
  await client.query(`INSERT INTO ${quote(table)} (${keys.map(quote).join(",")}) VALUES (${keys.map((_, i) => `$${i + 1}`).join(",")})`, Object.values(row));
}
const now = new Date(), teacherId = randomUUID(), studentId = randomUUID();
const blueprint = { schemaVersion: 1, learningObjectives: Array.from({ length: 4 }, (_, i) => ({ id: `o${i}`, label: `Concept ${i}`, description: `Explain concept ${i}`, weight: i + 1, required: true, requiredEvidence: ["Definition", "Application"] })), rubric: [], questionTracks: ["implementation", "testing"] };
const result = { schemaVersion: 1, overallLevel: "PARTIAL", dimensions: [{ objectiveId: "o0", level: "PARTIAL", evidenceSequences: [2] }] };
const snapshot = { version: 1, title: "Historical DSA", instructions: "Explain algorithms", blueprint, rubric: [], material: { id: "material", text: "Binary search assignment" } };
const submissionSnapshot = { version: 1, submissionId: "submission", submissionVersion: 3, files: [{ id: "solution", sha256: "b".repeat(64) }], extractedContext: "const answer = 42" };
try {
  const old = (await readdir(root)).filter(name => /^\d/.test(name) && name < guard).sort(); assert.equal(old.length, 14);
  for (const name of old) await client.query(await sql(name));
  for (const [id, role] of [[teacherId, "TEACHER"], [studentId, "STUDENT"]]) await insert("User", { id, email: `${id}@migration.fixture.invalid`, accountRole: role, updatedAt: now });
  await insert("Classroom", { id: "classroom", ownerId: teacherId, name: "Migration fixture", joinCodeHash: "fixture-hash", joinCodeLast4: "TEST", updatedAt: now });
  await insert("Assignment", { id: "assignment", classroomId: "classroom", title: "Historical DSA", instructions: "Explain algorithms", status: "PUBLISHED", opensAt: now, dueAt: new Date(now.getTime() + 3600000), rubric: "[]", blueprint: JSON.stringify(blueprint), blueprintVersion: 3, rubricReviewedAt: now, rubricReviewedRevision: 1, updatedAt: now });
  await insert("AssignmentParticipant", { id: "participant", assignmentId: "assignment", studentId, status: "COMPLETED", updatedAt: now });
  await insert("AssignmentSubmission", { id: "submission", participantId: "participant", version: 3, status: "LOCKED", repositoryUrl: "https://github.com/fixture/old-solution", submittedAt: now, lockedAt: now, updatedAt: now });
  const asset = { resourceType: "raw", deliveryType: "private", originalFilename: "solution.ts", mimeType: "text/plain", byteSize: 17, sha256: "b".repeat(64), extractedText: "const answer = 42" };
  await insert("StoredAsset", { ...asset, id: "solution", ownerType: "SUBMISSION", submissionId: "submission", cloudinaryPublicId: "fixture/historical-solution" });
  await insert("StoredAsset", { ...asset, id: "material", ownerType: "ASSIGNMENT", assignmentId: "assignment", cloudinaryPublicId: "fixture/material", originalFilename: "assignment.pdf", mimeType: "application/pdf", extractedText: "Binary search assignment" });
  await insert("AssetOperation", { id: "solution-delete", kind: "DELETE", ownerType: "SUBMISSION", ownerId: "submission", cloudinaryPublicId: "fixture/historical-solution", expiresAt: now, retryAt: now, updatedAt: now });
  await insert("InterviewAccessGrant", { id: "grant", participantId: "participant", type: "ORIGINAL", opensAt: now, closesAt: new Date(now.getTime() + 3600000), createdById: teacherId });
  await insert("AssignmentInterviewAttempt", { id: "attempt", participantId: "participant", grantId: "grant", attemptNumber: 1, submissionVersion: 3, status: "COMPLETED", startedAt: now, endedAt: now, assignmentSnapshot: JSON.stringify(snapshot), submissionSnapshot: JSON.stringify(submissionSnapshot), updatedAt: now });
  await insert("AssignmentInterviewMessage", { id: "question", attemptId: "attempt", sequence: 1, role: "ASSISTANT", kind: "QUESTION", content: "Search space ka kya hota hai?" });
  await insert("AssignmentInterviewMessage", { id: "answer", attemptId: "attempt", sequence: 2, role: "USER", kind: "ANSWER", content: "Half ho jata hai." });
  await insert("InterviewEvaluation", { id: "evaluation", attemptId: "attempt", status: "READY", rubricVersion: 3, result: JSON.stringify(result), updatedAt: now });
  for (const status of ["CREATED", "IN_PROGRESS", "COMPLETING"]) {
    await client.query('UPDATE "AssignmentInterviewAttempt" SET "status" = $1 WHERE "id" = $2', [status, "attempt"]);
    await assert.rejects(client.query(await sql(guard)), /Drain\/cancel reserved and finish active interviews/);
    assert.equal((await client.query("SELECT to_regnamespace('viva_archive') AS archive")).rows[0].archive, null);
  }
  await client.query('UPDATE "AssignmentInterviewAttempt" SET "status" = $1 WHERE "id" = $2', ["COMPLETED", "attempt"]);
  await client.query(await sql(guard)); await client.query(await sql(phaseA)); await client.query(await sql(phaseC));
  const archives = (await client.query('SELECT "kind", "payload" FROM viva_archive."LegacyRecord" ORDER BY "kind"')).rows;
  assert.deepEqual(archives.map(row => row.kind), ["Assignment", "AssignmentSubmission", "AttemptSubmissionContext", "ParticipantSubmissionPolicy", "SubmissionAsset", "SubmissionAssetOperation"]);
  assert.deepEqual(archives.find(row => row.kind === "AttemptSubmissionContext").payload.submissionSnapshot, submissionSnapshot);
  assert.equal(archives.find(row => row.kind === "SubmissionAsset").payload.cloudinaryPublicId, "fixture/historical-solution");
  assert.equal(archives.find(row => row.kind === "AssignmentSubmission").payload.version, 3);
  const assignment = (await client.query('SELECT * FROM "Assignment" WHERE "id" = $1', ["assignment"])).rows[0];
  assert.equal(assignment.assessmentPlan.objectives.length, 4);
  assert.deepEqual(assignment.assessmentPlan.objectives[0], { id: "o0", title: "Concept 0", description: "Explain concept 0", expectedKnowledge: ["Definition", "Application"] });
  assert.equal(assignment.planVersion, 3); assert.equal(assignment.planReviewedRevision, null);
  assert.equal("rubric" in assignment, false); assert.equal("blueprint" in assignment, false);
  assert.equal((await client.query("SELECT to_regclass('public.\"AssignmentSubmission\"') AS obsolete")).rows[0].obsolete, null);
  assert.deepEqual((await client.query('SELECT "content" FROM "AssignmentInterviewMessage" ORDER BY "sequence"')).rows.map(row => row.content), ["Search space ka kya hota hai?", "Half ho jata hai."]);
  const evaluation = (await client.query('SELECT * FROM "InterviewEvaluation"')).rows[0];
  assert.deepEqual(evaluation.result, result); assert.equal(evaluation.planVersion, 3); assert.equal(evaluation.status, "READY");
  const attempt = (await client.query('SELECT * FROM "AssignmentInterviewAttempt"')).rows[0];
  assert.deepEqual(attempt.assignmentSnapshot, snapshot); assert.equal("submissionSnapshot" in attempt, false); assert.equal("submissionVersion" in attempt, false);
  assert.equal((await client.query('SELECT count(*)::int AS count FROM "StoredAsset"')).rows[0].count, 1);
  assert.equal((await client.query('SELECT count(*)::int AS count FROM "AssetOperation"')).rows[0].count, 0);
  assert.equal((await client.query("SELECT count(*)::int AS count FROM pg_namespace n, LATERAL aclexplode(n.nspacl) acl WHERE n.nspname = 'viva_archive' AND acl.grantee = 0")).rows[0].count, 0);
  console.log(JSON.stringify({ database, historicalMigrationsApplied: old.length, vivaMigrationsApplied: 3, liveAttemptGuardsVerified: 3, archiveKindsVerified: archives.length, assignmentMaterialPreserved: true, transcriptPreserved: true, historicalEvaluationPreserved: true, obsoleteSchemaRemoved: true, remoteFilesUntouched: true }));
} finally { await client.end(); }
