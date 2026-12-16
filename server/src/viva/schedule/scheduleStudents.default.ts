import { scheduleStudents as createScheduler, type ScheduleStudentsInput } from "./scheduleStudents.js";

export async function scheduleStudents(input: ScheduleStudentsInput) {
  const { prisma } = await import("../../lib/prisma.js");
  return createScheduler({ db: prisma, now: () => new Date() })(input);
}
