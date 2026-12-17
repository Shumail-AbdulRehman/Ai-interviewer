import type { SpokenLanguage } from "../audio/phrases.js";
import type { QuestionSource } from "../contracts/coverage.js";
import type { LiveMove } from "../contracts/liveTurn.js";
import type { Topic } from "../contracts/topicGuide.js";
import type { GuideSpeechScript } from "../guide/guidePrompt.js";
import { speaksLanguage } from "./examinerPrompt.js";
import { isDouble } from "./oneQuestion.js";
import { openerIndex, type VarietySeed } from "./variety.js";

export type PreparedQuestion = { text: string; clipKey: string };
type Choice = PreparedQuestion & { source: QuestionSource; move: LiveMove | "opening" };

type Deps = {
  hasClip(key: string): boolean;
  speechScript: GuideSpeechScript;
  /** Decides which first questions this student gets. */
  variety: VarietySeed;
};

/** Picks questions that were written and recorded when the assignment was published. Only ones with audio are offered. */
export function createPreparedQuestions({ hasClip, speechScript, variety }: Deps) {
  type Candidate = [text: string | undefined, clipKey: string];

  function pick(original: Candidate, english: Candidate, language: SpokenLanguage): PreparedQuestion | undefined {
    for (const [text, clipKey] of language === "en" ? [english, original] : [original]) {
      if (text && hasClip(clipKey) && speaksLanguage(text, language, speechScript)) return { text, clipKey };
    }
  }

  /** Every version of the topic's first question, starting with the one drawn for this student. */
  function openings(topic: Topic, language: SpokenLanguage): PreparedQuestion[] {
    const versions = [{ text: topic.openingQuestion, english: topic.openerEnglish, key: topic.id },
      ...(topic.otherOpeners ?? []).map((version, index) => ({ ...version, key: `${topic.id}:${index + 1}` }))];
    const drawn = openerIndex(variety, topic.id, versions.length);
    const playable = [...versions.slice(drawn), ...versions.slice(0, drawn)].flatMap(({ text, english, key }) =>
      pick([text, `topic_opener:${key}`], [english, `topic_opener_en:${key}`], language) ?? []);
    // Some older guides have a version that asks two things at once.
    return playable.sort((a, b) => Number(isDouble(a.text)) - Number(isDouble(b.text)));
  }
  const opening = (topic: Topic, language: SpokenLanguage) => openings(topic, language).at(0);
  const easier = (topic: Topic, language: SpokenLanguage) => pick(
    [topic.easierQuestion, `topic_easier:${topic.id}`], [topic.easierQuestionEnglish, `topic_easier_en:${topic.id}`], language);

  function followUp(topic: Topic, pointId: string | undefined, language: SpokenLanguage) {
    const point = topic.understandingPoints.find(({ id }) => id === pointId);
    return point && pick([point.followUp, `point_follow_up:${point.id}`], [point.followUpEnglish, `point_follow_up_en:${point.id}`], language);
  }

  return {
    easier,
    /** The recorded question about one point. */
    followUp,
    /** A topic's first question. An older guide can have an opener that fails today's wording checks. */
    opener: (topic: Topic, language: SpokenLanguage) => opening(topic, language) ?? easier(topic, language)
      ?? (language === "ur" ? opening(topic, "en") : undefined),
    /** Every prepared question for a topic, to find the clip of a question that was asked before a reconnect. */
    all: (topic: Topic) => (["en", "ur"] as const).flatMap(language => [
      ...openings(topic, language), easier(topic, language), ...topic.understandingPoints.map(({ id }) => followUp(topic, id, language)),
    ]).filter(question => question !== undefined),
    /** The best question about one point when the live reply cannot be used: its own follow-up, then the easier question. */
    about(topic: Topic, pointId: string | undefined, language: SpokenLanguage, asked: ReadonlySet<string>): Choice | undefined {
      const specific = followUp(topic, pointId, language);
      if (specific && !asked.has(specific.text)) return { ...specific, source: "prepared", move: "target_gap" };
      const simpler = easier(topic, language);
      if (simpler && !asked.has(simpler.text)) return { ...simpler, source: "easier", move: "step_down" };
    },
  };
}
