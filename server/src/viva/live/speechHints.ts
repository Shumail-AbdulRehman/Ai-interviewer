import type { SpeechHints } from "../../services/assemblyRealtimeStt.service.js";
import type { TopicGuide } from "../contracts/topicGuide.js";

const MAX_TERMS = 60;
const common = new Set(`about above after again against almost also although always another answer because become before being below between both cannot change could
different does doing down during each either else enough even every example explain find first following from given gives have having here high however important instead into itself just keep
know known large later leads learn least less like likely long made main make makes many mean means might more most much must need needs never next number often only other others over part
people place point possible rather reason result right same second several should show shows since small some something still student such sure take than that their them then there these they thing things
this those through time together under understand unless until upon used uses using usually very want well were what when where whether which while will with within without work works would wrong your`.split(/\s+/u));

/** The words students are likely to say in this interview: the topic names, then the words the topics come back to most. */
export function speechHints({ topics }: TopicGuide): SpeechHints {
  const names = topics.map(topic => topic.name.trim());
  const counts = new Map<string, number>();
  for (const topic of topics) {
    const text = [topic.name, topic.modelExplanation, ...topic.understandingPoints.map(point => point.text)].join(" ");
    for (const word of text.toLowerCase().match(/[a-z][a-z-]{3,}/gu) ?? []) {
      if (!common.has(word)) counts.set(word, (counts.get(word) ?? 0) + 1);
    }
  }
  const words = [...counts].filter(([, count]) => count > 1).sort((a, b) => b[1] - a[1]).map(([word]) => word);
  return { topics: names, terms: [...new Set([...names, ...words])].slice(0, MAX_TERMS) };
}
