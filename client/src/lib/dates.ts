type When = string | Date;

function format(options: Intl.DateTimeFormatOptions) {
  return (when: When, timeZone?: string) => new Intl.DateTimeFormat("en-GB", { ...options, timeZone })
    .formatToParts(new Date(when)).filter(({ type }) => type !== "literal").map(({ value }) => value).join(" ");
}

const weekdayDay = format({ weekday: "short", day: "numeric", month: "short" });
const clock = (when: When, timeZone?: string) =>
  new Intl.DateTimeFormat("en-GB", { hour: "numeric", minute: "2-digit", hour12: true, timeZone }).format(new Date(when)).toLowerCase();

/** 17 Dec */
export const shortDate = format({ day: "numeric", month: "short" });
/** Wednesday 17 December */
export const fullDate = format({ weekday: "long", day: "numeric", month: "long" });
/** Wed 17 Dec, 11:59 pm */
export const shortDateTime = (when: When, timeZone?: string) => `${weekdayDay(when, timeZone)}, ${clock(when, timeZone)}`;
/** Wednesday 17 December, 11:59 pm */
export const fullDateTime = (when: When, timeZone?: string) => `${fullDate(when, timeZone)}, ${clock(when, timeZone)}`;

/** A calendar date as YYYY-MM-DD in the given time zone. */
export function dateKey(when: When, timeZone?: string) {
  return new Intl.DateTimeFormat("en-CA", { year: "numeric", month: "2-digit", day: "2-digit", timeZone }).format(new Date(when));
}

export function minutesText(seconds: number) {
  return `${Math.max(1, Math.round(seconds / 60))} min`;
}
