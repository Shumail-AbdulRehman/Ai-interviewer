import { prisma } from "../src/lib/prisma.js";
import { reconcileStudentSlots } from "../src/viva/schedule/reconcileStudentSlots.default.js";

const assignmentId = process.argv[2];

try {
  if (!assignmentId || process.argv.length !== 3) {
    console.error("Usage: npx tsx scripts/backfillVivaStudentSlots.ts <assignmentId>");
    process.exitCode = 1;
  } else {
    const result = await reconcileStudentSlots({ assignmentId });
    console.info("Viva student slot backfill", result);
    if (result.assignments !== 1 || result.failed > 0) process.exitCode = 1;
  }
} catch {
  console.error("Viva student slot backfill failed.");
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
