import { prisma } from "../../lib/prisma.js";
import { createStudentSlotReconciler } from "./reconcileStudentSlots.js";
import { scheduleStudents } from "./scheduleStudents.default.js";

export const reconcileStudentSlots = createStudentSlotReconciler({
  db: prisma,
  schedule: scheduleStudents,
  now: () => new Date(),
  onError: assignmentId => console.error("Could not reconcile Viva student slots", { assignmentId }),
});
