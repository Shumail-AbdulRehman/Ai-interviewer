import { useState } from "react";
import { EmptyBlock, VerdictMark } from "@/components/viva/ui";
import { plural } from "@/lib/shellModel";
import { transcriptParts, type TranscriptRun } from "@/lib/transcriptModel";
import type { StudentReport } from "@/lib/vivaTypes";

const tones = { wrong: "w", right: "c", plain: "" };

function Run({ text, urdu, tone, hit }: TranscriptRun) {
  const content = hit ? <span className="hit">{text}</span> : text;
  const toned = tone === "plain" ? content : <mark className={tones[tone]}>{content}</mark>;
  return urdu ? <span lang="ur">{toned}</span> : toned;
}

/** Everything both speakers said. A section of its own in the report, always open. */
export function Transcript({ report, studentName }: { report: Pick<StudentReport, "transcript" | "topics">; studentName: string }) {
  const [search, setSearch] = useState("");
  const parts = transcriptParts(report, search);
  const found = parts.reduce((total, { turns }) => total + turns.length, 0);
  const answers = report.transcript.filter(({ speaker }) => speaker === "student").length;
  return (
    <section className="topic" id="transcript" aria-labelledby="transcript-title">
      <div className="sec-h">
        <div><h2 id="transcript-title">Full transcript</h2><p>{answers ? `Everything that was said, ${plural(answers, "answer")}` : "Everything that was said"}</p></div>
        {report.transcript.length > 0 && (
          <input className="in w-[240px]! min-h-10! max-[900px]:w-full!" type="search" placeholder="Search the transcript" aria-label="Search the transcript"
            value={search} onChange={event => setSearch(event.target.value)} />
        )}
      </div>
      <p role="status" className="sr">{search.trim() && `${plural(found, "message")} found`}</p>
      {report.transcript.length === 0 ? (
        <EmptyBlock heading="h3" title="Nothing was recorded">The interview ended before anyone spoke.</EmptyBlock>
      ) : parts.length === 0 ? (
        <EmptyBlock heading="h3" title="No message matches">Try another word.</EmptyBlock>
      ) : (
        <div className="script" tabIndex={0} role="region" aria-label="Transcript messages">
          {parts.map(({ topic, turns }, index) => (
            <div key={topic?.id ?? `start-${index}`}>
              {topic && <h3 className="sdiv"><VerdictMark verdict={topic.verdict} />{topic.name}</h3>}
              <ol>
                {turns.map(({ sequence, speaker, elapsed, createdAt, newSpeaker, runs }) => (
                  <li key={sequence} className={speaker === "student" ? "st-turn" : undefined}>
                    <span className={newSpeaker ? "sname" : "sr"}>{speaker === "examiner" ? "Examiner" : studentName}</span>
                    <div><p dir="auto">{runs.map(run => <Run key={run.start} {...run} />)}</p><time dateTime={createdAt}>{elapsed}</time></div>
                  </li>
                ))}
              </ol>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
