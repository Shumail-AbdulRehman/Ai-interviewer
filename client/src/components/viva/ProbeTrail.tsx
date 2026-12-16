import { probeTrailSteps } from "@/lib/studentReportModel";
import type { StudentReport } from "@/lib/vivaTypes";

type Topic = StudentReport["topics"][number];
const tones = { wrong: "w", right: "c" };

function Explanation({ quote, why, correctIdea }: { quote?: string; why: string | null; correctIdea: string | null }) {
  if (!why && !correctIdea) return null;
  return (
    <dl className="fix">
      {why && <div><dt>What is wrong</dt><dd dir="auto">{quote && <q className="text-ink">{quote}</q>}{quote && " "}{why}</dd></div>}
      {correctIdea && <div><dt>The right idea</dt><dd dir="auto">{correctIdea}</dd></div>}
    </dl>
  );
}

/** Each question beside its answer, then what was wrong with it. */
export function ProbeTrail({ topic, studentName }: { topic: Topic; studentName: string }) {
  const steps = probeTrailSteps(topic.steps);
  const explanations = steps.flatMap(step => step.explanations);
  // Older reports explain a topic once and not for each wrong answer.
  const older = topic.steps.every(step => step.wrongStatements === undefined);
  return (
    <>
      {steps.length > 0 && (
        <ol className="ex">
          {steps.map(({ kind, question, answer, questionSequence, answerSequence, answerRuns, broke, showsCorrection }, index) => (
            <li key={questionSequence ?? answerSequence ?? index} className={broke ? "broke" : undefined}>
              <div><small>{broke ? "Understanding broke here" : kind}</small><span dir="auto" className="block whitespace-pre-wrap wrap-anywhere">{question}</span></div>
              <div>
                <small>{studentName}{showsCorrection && <span className="text-blue">, corrected it themselves</span>}</small>
                {answer === null ? <span className="faint">No answer recorded</span> : (
                  <span dir="auto" className="block whitespace-pre-wrap wrap-anywhere">
                    {answerRuns.map(({ start, text, tone }) => tone === "plain" ? text : <mark key={start} className={tones[tone]}>{text}</mark>)}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ol>
      )}
      {explanations.map((item, index) => <Explanation key={`${item.start}-${index}`} {...item} quote={explanations.length > 1 ? item.quote : undefined} />)}
      {older && <Explanation why={topic.whatsWrong} correctIdea={topic.correctIdea} />}
    </>
  );
}
