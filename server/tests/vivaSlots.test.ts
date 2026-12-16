import assert from "node:assert/strict";
import { test } from "node:test";
import { capacity, planSlots } from "../src/viva/schedule/slots.js";

const window = {
  from: "2026-12-14",
  to: "2026-12-16",
  dailyStartMinute: 9 * 60,
  dailyEndMinute: 16 * 60,
  timezone: "Asia/Karachi",
};
const now = new Date("2026-12-13T00:00:00Z");
const minute = 60_000;
const student = { id: "student", name: "Student" };

test("capacity counts 35 complete 12-minute blocks per day for three inclusive days", () => {
  assert.deepEqual(capacity({ ...window, slotMinutes: 12 }), { slots: 105, availableMinutes: 1260 });
  const students = Array.from({ length: 105 }, (_, index) => ({ id: String(index), name: "Student" }));
  const plan = planSlots({ students, window, now });
  assert.equal(plan[34].slotStartsAt.toISOString(), "2026-12-14T10:48:00.000Z");
  assert.equal(plan[35].slotStartsAt.toISOString(), "2026-12-15T04:00:00.000Z");
});

test("42 students spread evenly across the three days and throughout each day's hours", () => {
  const students = Array.from({ length: 42 }, (_, index) => ({ id: String(index), name: "Student" }));
  const plan = planSlots({ students, window, now });
  for (const date of ["14", "15", "16"]) {
    const day = plan.filter(slot => slot.slotStartsAt.toISOString().startsWith(`2026-12-${date}`));
    assert.equal(day.length, 14);
    assert.equal(day[0].slotStartsAt.toISOString().slice(11, 16), "04:12");
    assert.equal(day[13].slotStartsAt.toISOString().slice(11, 16), "10:36");
    for (let index = 1; index < day.length; index++) {
      const gap = day[index].slotStartsAt.getTime() - day[index - 1].slotStartsAt.getTime();
      assert.ok(gap === 24 * minute || gap === 36 * minute);
    }
  }
});

test("plans sort by name then ID and exclude starts before the lead time or too near occupied slots", () => {
  const students = [{ id: "2", name: "Amina" }, { id: "3", name: "Sara" }, { id: "1", name: "Amina" }];
  const smallWindow = { ...window, to: window.from, dailyEndMinute: 10 * 60 + 12 };
  const now = new Date("2026-12-14T03:12:00Z");
  const existingSlots = [new Date("2026-12-14T04:30:00Z")];
  const plan = planSlots({ students, window: smallWindow, now, existingSlots });
  assert.deepEqual(plan.map(slot => slot.studentId), ["1", "2", "3"]);
  assert.deepEqual(plan.map(slot => slot.slotStartsAt.toISOString().slice(11, 16)), ["04:12", "04:48", "05:00"]);
  assert.deepEqual(planSlots({ students: students.toReversed(), window: smallWindow, now, existingSlots }), plan);
});

test("22:00 to 23:00 in Karachi produces the correct UTC instants and join window", () => {
  const lateWindow = {
    ...window,
    from: new Date("2026-12-14T00:00:00Z"),
    to: new Date("2026-12-14T00:00:00Z"),
    dailyStartMinute: 22 * 60,
    dailyEndMinute: 23 * 60,
  };
  const students = Array.from({ length: 5 }, (_, index) => ({ id: String(index), name: "Student" }));
  const plan = planSlots({ students, window: lateWindow, now });
  assert.deepEqual(plan.map(slot => slot.slotStartsAt.toISOString()), [
    "2026-12-14T17:00:00.000Z", "2026-12-14T17:12:00.000Z", "2026-12-14T17:24:00.000Z",
    "2026-12-14T17:36:00.000Z", "2026-12-14T17:48:00.000Z",
  ]);
  assert.equal(plan[0].opensAt.toISOString(), "2026-12-14T16:55:00.000Z");
  assert.equal(plan[0].closesAt.toISOString(), "2026-12-14T17:15:00.000Z");
});

test("timezone transitions skip nonexistent times and choose the earlier repeated time", () => {
  const spring = { from: "2026-03-08", to: "2026-03-08", dailyStartMinute: 60, dailyEndMinute: 240, timezone: "America/New_York" };
  assert.deepEqual(capacity(spring), { slots: 10, availableMinutes: 120 });
  const springPlan = planSlots({
    window: { ...spring, dailyEndMinute: 192 }, students: [student], now: new Date("2026-03-08T05:49:00Z"),
  });
  assert.equal(springPlan[0].slotStartsAt.toISOString(), "2026-03-08T07:00:00.000Z");

  const fall = { ...spring, from: "2026-11-01", to: "2026-11-01", dailyEndMinute: 72 };
  const plan = planSlots({ window: fall, students: [student], now: new Date("2026-11-01T04:00:00Z") });
  assert.equal(plan[0].slotStartsAt.toISOString(), "2026-11-01T05:00:00.000Z");
});
