import assert from "node:assert/strict";
import test from "node:test";
import { currentStudentStatus, reservationHasExpired } from "../src/lib/studentEligibility.ts";
const deadline = '2026-10-01T10:00:00Z';
const item = {status: 'INTERVIEW_AVAILABLE', assignment: {dueAt: deadline}};
test('new interview closes at the exact deadline', () => {
 assert.equal(currentStudentStatus(item, Date.parse(deadline)-1), 'INTERVIEW_AVAILABLE');
 assert.equal(currentStudentStatus(item, Date.parse(deadline)), 'MISSED');
});
test('active interviews survive the assignment deadline', () => {
 assert.equal(currentStudentStatus({...item, status: 'IN_PROGRESS'}, Date.parse(deadline)+1), 'IN_PROGRESS');
});
test('explicit retake uses its individual deadline', () => {
 assert.equal(currentStudentStatus({...item, status: 'RETAKE_AVAILABLE', effectiveStartDeadline: '2026-10-02T10:00:00Z'}, Date.parse(deadline)+1), 'RETAKE_AVAILABLE');
});
test('an activated interview survives expiry of its earlier reservation', () => {
 const now = Date.parse('2026-10-01T10:06:00Z');
 const reservation = {status: 'CREATED', reservationExpiresAt: '2026-10-01T10:05:00Z', finishBy: null};
 assert.equal(reservationHasExpired(reservation, null, now), true);
 assert.equal(reservationHasExpired(reservation, '2026-10-01T10:20:00Z', now), false);
 assert.equal(reservationHasExpired({...reservation, status: 'IN_PROGRESS', finishBy: '2026-10-01T10:20:00Z'}, null, now), false);
});
