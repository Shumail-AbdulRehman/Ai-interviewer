function parts(date: Date, timeZone: string) {
  const values = new Intl.DateTimeFormat("en-US", { timeZone, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(date);
  const item = (name: string) => Number(values.find(part => part.type === name)?.value);
  return { year: item("year"), month: item("month"), day: item("day"), hour: item("hour"), minute: item("minute") };
}

export function formatClassroomDate(value: Date | string, timeZone: string): string {
  const { year, month, day, hour, minute } = parts(new Date(value), timeZone);
  const two = (number: number) => String(number).padStart(2, "0");
  return `${year}-${two(month)}-${two(day)}T${two(hour)}:${two(minute)}`;
}

export function classroomDateToIso(value: string, timeZone: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(value);
  if (!match) throw new Error("Choose a valid date and time.");
  const [year, month, day, hour, minute] = match.slice(1).map(Number);
  const localAsUtc = Date.UTC(year, month - 1, day, hour, minute);
  const offsets = new Set<number>();
  for (const delta of [-86_400_000, 0, 86_400_000]) {
    const sample = localAsUtc + delta;
    const p = parts(new Date(sample), timeZone);
    offsets.add(Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(sample / 60_000) * 60_000);
  }
  const matches = [...offsets].map(offset => new Date(localAsUtc - offset)).filter(candidate => formatClassroomDate(candidate, timeZone) === value);
  if (matches.length !== 1) throw new Error(matches.length ? "This time occurs twice in the classroom time zone. Choose another time." : "This time does not exist in the classroom time zone. Choose another time.");
  return matches[0].toISOString();
}
