import type { NotEnoughTimeDetails } from "../contracts/dto.js";

const minuteMs = 60_000;
const dayMs = 24 * 60 * minuteMs;
export const SLOT_MINUTES = 12;

export type SlotWindow = {
  // Strings and UTC Date values represent calendar dates, as in Prisma @db.Date.
  from: Date | string;
  to: Date | string;
  dailyStartMinute: number;
  dailyEndMinute: number;
  timezone?: string;
};

export type SlotStudent = { id: string; name: string };
export type Slot = { slotStartsAt: Date; opensAt: Date; closesAt: Date };
export type PlannedSlot = Slot & { studentId: string };

export class NotEnoughTimeError extends Error {
  readonly code = "NOT_ENOUGH_TIME";

  constructor(public readonly details: NotEnoughTimeDetails) {
    super("There is not enough time to schedule every student.");
    this.name = "NotEnoughTimeError";
  }
}

function calendarDay(value: Date | string): number {
  if (value instanceof Date && Number.isFinite(value.getTime())) {
    return Math.floor(value.getTime() / dayMs) * dayMs;
  }
  if (typeof value === "string" && /^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const day = Date.parse(value);
    if (Number.isFinite(day) && new Date(day).toISOString().slice(0, 10) === value) return day;
  }
  throw new RangeError("Expected an interview calendar date.");
}

function getSchedule(window: SlotWindow, slotMinutes = SLOT_MINUTES) {
  const { dailyStartMinute, dailyEndMinute, timezone = "Asia/Karachi" } = window;
  if (!Number.isInteger(dailyStartMinute) || !Number.isInteger(dailyEndMinute)
    || dailyStartMinute < 0 || dailyEndMinute > 1440 || dailyEndMinute <= dailyStartMinute
    || !Number.isInteger(slotMinutes) || slotMinutes <= 0) {
    throw new RangeError("Expected a valid daily schedule and slot duration.");
  }
  const from = calendarDay(window.from);
  const to = calendarDay(window.to);
  if (from > to) throw new RangeError("The interview dates are reversed.");

  const formatter = new Intl.DateTimeFormat("en-US", { timeZone: timezone, timeZoneName: "longOffset" });
  function offsetAt(instant: number): number {
    const offset = formatter.formatToParts(instant).find(part => part.type === "timeZoneName")!.value;
    if (offset === "GMT") return 0;
    const [hours, minutes, seconds = 0] = offset.slice(4).split(":").map(Number);
    return (offset[3] === "-" ? -1 : 1) * (hours * 60 * minuteMs + minutes * minuteMs + seconds * 1000);
  }

  const slotMs = slotMinutes * minuteMs;
  function* starts(firstDay: number, lastDay: number) {
    let previous = -Infinity;
    for (let day = firstDay; day <= lastDay; day += dayMs) {
      // Resolve wall-clock times by testing nearby offsets, as in classroomTime.ts.
      // A gap yields no match. A repeated wall-clock time uses its earlier instant.
      const offsets = new Set([offsetAt(day - dayMs), offsetAt(day), offsetAt(day + dayMs)]);
      const start = day + dailyStartMinute * minuteMs;
      const end = day + dailyEndMinute * minuteMs;
      for (let local = start; local + slotMs <= end; local += slotMs) {
        let instant = Infinity;
        for (const offset of offsets) {
          const candidate = local - offset;
          if (offsetAt(candidate) === offset) instant = Math.min(instant, candidate);
        }
        if (!Number.isFinite(instant) || instant - previous < slotMs) continue;
        const localFinish = instant + slotMs + offsetAt(instant + slotMs - 1);
        if (localFinish < start || localFinish > end) continue;
        yield instant;
        previous = instant;
      }
    }
  }

  return { from, to, end: to + dailyEndMinute * minuteMs, starts, offsetAt };
}

export function interviewWindowHasEnded(window: SlotWindow, now: Date): boolean {
  const schedule = getSchedule(window);
  const instant = now.getTime();
  return instant + schedule.offsetAt(instant) >= schedule.end;
}

function* freeStarts(starts: Iterable<number>, earliest: number, taken: readonly Date[]) {
  const occupied = taken.map(date => date.getTime()).sort((a, b) => a - b);
  const spacing = SLOT_MINUTES * minuteMs;
  let index = 0;
  for (const start of starts) {
    if (start < earliest) continue;
    while (index < occupied.length && occupied[index] <= start - spacing) index++;
    if (index === occupied.length || occupied[index] >= start + spacing) yield start;
  }
}

function slotAt(start: number): Slot {
  return {
    slotStartsAt: new Date(start),
    opensAt: new Date(start - 5 * minuteMs),
    closesAt: new Date(start + 15 * minuteMs),
  };
}

export function capacity({ slotMinutes = SLOT_MINUTES, ...window }: SlotWindow & { slotMinutes?: number }) {
  const schedule = getSchedule(window, slotMinutes);
  let slots = 0;
  for (const _ of schedule.starts(schedule.from, schedule.to)) slots++;
  return { slots, availableMinutes: slots * slotMinutes };
}

const nameOrder = new Intl.Collator("en");

export function planSlots({ students, window, now, existingSlots = [], allowPartial = false }: {
  students: readonly SlotStudent[];
  window: SlotWindow;
  now: Date;
  existingSlots?: readonly Date[];
  allowPartial?: boolean;
}): PlannedSlot[] {
  if (students.length === 0) return [];
  const schedule = getSchedule(window);
  const earliest = now.getTime() + 60 * minuteMs;
  const firstDay = Math.floor((earliest + schedule.offsetAt(earliest)) / dayMs) * dayMs;
  const free = [...freeStarts(schedule.starts(Math.max(firstDay, schedule.from), schedule.to), earliest, existingSlots)];
  if (!allowPartial && free.length < students.length) {
    throw new NotEnoughTimeError({ needed: students.length * SLOT_MINUTES, available: free.length * SLOT_MINUTES });
  }

  const ordered = [...students].sort((a, b) => nameOrder.compare(a.name, b.name) || (a.id < b.id ? -1 : Number(a.id > b.id)))
    .slice(0, free.length);
  // Use the middle start of each equal share of the available timetable.
  return ordered.map((student, index) => ({
    studentId: student.id,
    ...slotAt(free[Math.floor((index + 0.5) * free.length / ordered.length)]),
  }));
}
