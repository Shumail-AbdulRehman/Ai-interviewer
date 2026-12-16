import { transcriptRuns } from "@/lib/studentReportModel";

/**
 * Text that can mix English and Urdu script. The Urdu parts carry their language and nothing else:
 * an isolated part (bdi, or one with its own dir) is skipped by dir="auto" on the parent, and a
 * sentence that starts in Urdu would then be laid out from the left, in the wrong word order.
 */
export function SpokenText({ text }: { text: string }) {
  return transcriptRuns(text).map(run => run.urdu ? <span key={run.start} lang="ur">{run.text}</span> : run.text);
}
