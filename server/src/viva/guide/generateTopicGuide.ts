import type { Response, ResponseCreateParamsNonStreaming } from "openai/resources/responses/responses";
import { z } from "zod";
import { config } from "../../config/env.js";
import { generatedTopicGuideSchema, type TopicGuide } from "../contracts/topicGuide.js";
import { revealsPoint } from "../live/hints.js";
import { isDouble } from "../live/oneQuestion.js";
import { isNeutralExaminerQuestion } from "../live/wording.js";
import {
  buildGuideInstructions, GUIDE_PROMPT_VERSION, MAX_ENGLISH_QUESTION_WORDS, MAX_PREPARED_QUESTION_WORDS, preparedQuestionRule, type GuideSpeechScript,
} from "./guidePrompt.js";
import { easierWords, hardWords } from "./hardWords.js";
import type { PdfSections } from "./pdfSections.js";

export type TopicGuideInput = PdfSections & {
  title: string;
  minDurationMinutes: number;
  maxDurationMinutes: number;
};

export type TopicGuideDeps = {
  ai: {
    responses: {
      create(request: ResponseCreateParamsNonStreaming): Promise<Pick<Response, "output_text">>;
    };
  };
  model: string;
  speechScript?: GuideSpeechScript;
};

export class TopicGuideError extends Error {
  readonly code = "GUIDE_INVALID";
  readonly reason: string | undefined;
  readonly #validationIssues: readonly (readonly string[])[];

  constructor(validationIssues: readonly (readonly string[])[] = []) {
    super("Could not generate a valid topic guide. Please try again.");
    this.name = "TopicGuideError";
    this.#validationIssues = validationIssues;
    this.reason = validationIssues.at(-1)?.[0]?.slice(0, 180);
  }

  get validationIssues() {
    return this.#validationIssues;
  }
}

const outputFormat = {
  type: "json_schema",
  name: "viva_topic_guide",
  strict: true,
  schema: z.toJSONSchema(generatedTopicGuideSchema),
} as const;

function isPreparedQuestion(text: string, language: GuideSpeechScript | "english") {
  const hasUrduScript = /\p{Script=Arabic}/u.test(text);
  return hasUrduScript === (language === "urdu")
    && /[?؟]$/u.test(text)
    && text.split(/\s+/u).length <= MAX_PREPARED_QUESTION_WORDS
    && isNeutralExaminerQuestion(text);
}

/** What to change in a prepared question, or undefined when it is fine. Style alone must never cost a guide, so it only counts while there is a repair left. */
function questionFault(text: string, language: GuideSpeechScript | "english", topicName: string, strict: boolean): string | undefined {
  if (!isPreparedQuestion(text, language)) return preparedQuestionRule(language);
  if (!strict) return undefined;
  if (isDouble(text)) return "This asks two things. Ask only one of them.";
  if (language !== "english") return undefined;
  if (text.split(/\s+/u).length > MAX_ENGLISH_QUESTION_WORDS) return `Use at most ${MAX_ENGLISH_QUESTION_WORDS} words.`;
  const formal = hardWords(text, topicName);
  return formal.length ? `Use easier words: ${easierWords(formal)}.` : undefined;
}

const foldText = (text: string) => text.normalize("NFKC").toLowerCase().replace(/\s+/gu, " ").trim();

/** A citation is a supplied section label on its page, or a heading that really appears in that page's text
 * (PDFs without detectable headings are split into "Page N" sections). */
function citesSuppliedSection({ page, section }: { page: number; section: string }, sections: PdfSections["sections"]) {
  const onPage = sections.filter(source => source.page === page);
  if (onPage.some(source => source.section === section)) return true;
  const heading = foldText(section);
  return heading.length >= 3 && onPage.some(source => foldText(source.text).includes(heading));
}

// Regenerating a guide is slow, so accept a few points without a prepared follow-up. The examiner copes without one.
const MAX_MISSING_FOLLOW_UPS = 0.25;

/** Remove prepared follow-ups that fail their checks. The points themselves always stay. */
function checkFollowUps(guide: TopicGuide, speechScript: GuideSpeechScript, strict: boolean) {
  const errors: string[] = [];
  let points = 0;
  const topics = guide.topics.map((topic, topicIndex) => {
    const known = [topic.name, topic.openingQuestion, topic.easierQuestion ?? "", topic.openerEnglish ?? "", topic.easierQuestionEnglish ?? ""];
    return {
      ...topic,
      understandingPoints: topic.understandingPoints.map((point, pointIndex) => {
        points++;
        const checked = { ...point };
        for (const [field, language] of [["followUp", speechScript], ["followUpEnglish", "english"]] as const) {
          const question = point[field];
          const problem = !question ? preparedQuestionRule(language) : questionFault(question, language, topic.name, strict)
            ?? (revealsPoint(question, point.text, known) ? "Do not give away the understanding point. Ask for it without its key wording." : undefined);
          if (!problem) continue;
          errors.push(`topics.${topicIndex}.understandingPoints.${pointIndex}.${field}: ${problem}`);
          delete checked[field];
        }
        return checked;
      }),
    };
  });
  return { guide: { topics }, errors, repair: errors.length / (2 * points) > MAX_MISSING_FOLLOW_UPS };
}

/** Keep only the other first questions that pass their checks, are really different and give nothing away. */
function checkOpeners(guide: TopicGuide, speechScript: GuideSpeechScript): TopicGuide {
  return {
    topics: guide.topics.map(topic => {
      const known = [topic.name, topic.openingQuestion, topic.openerEnglish ?? ""];
      const seen = new Set([topic.openingQuestion, topic.openerEnglish, topic.easierQuestion, topic.easierQuestionEnglish].map(question => foldText(question ?? "")));
      const fair = (question: string) => !topic.understandingPoints.some(point => revealsPoint(question, point.text, known));
      return {
        ...topic,
        otherOpeners: topic.otherOpeners?.filter(({ text, english }) => {
          const repeated = [text, english].some(question => seen.has(foldText(question)));
          if (repeated || questionFault(text, speechScript, topic.name, true) || questionFault(english, "english", topic.name, true) || !fair(text) || !fair(english)) return false;
          seen.add(foldText(text)).add(foldText(english));
          return true;
        }),
      };
    }),
  };
}

type Draft = TopicGuide["topics"][number];

/** After a repair, one badly worded question must not cost the whole guide: use another first question, or do without the easier one. */
function rescueQuestions(topic: Draft, speechScript: GuideSpeechScript): Draft {
  const speaks = (text = "", english = "") => isPreparedQuestion(text, speechScript) && isPreparedQuestion(english, "english");
  const rescued = { ...topic };
  if (!speaks(topic.openingQuestion, topic.openerEnglish)) {
    const spare = topic.otherOpeners?.find(({ text, english }) => speaks(text, english));
    if (spare) {
      rescued.openingQuestion = spare.text;
      rescued.openerEnglish = spare.english;
      rescued.otherOpeners = topic.otherOpeners?.filter(version => version !== spare);
    }
  }
  if (!speaks(topic.easierQuestion, topic.easierQuestionEnglish)) {
    delete rescued.easierQuestion;
    delete rescued.easierQuestionEnglish;
  }
  return rescued;
}

function validateGuide(
  output: string,
  sections: PdfSections["sections"],
  speechScript: GuideSpeechScript,
  lastTry = false,
): { guide: TopicGuide } | { errors: string[] } {
  let json: unknown;
  try {
    json = JSON.parse(output);
  } catch {
    return { errors: ["guide: The output must be a JSON topic guide."] };
  }

  const result = generatedTopicGuideSchema.safeParse(json);
  if (!result.success) {
    return {
      errors: result.error.issues.map(issue => {
        // Model-supplied keys can contain document text.
        const message = issue.code === "unrecognized_keys" ? "Unexpected fields." : issue.message;
        return `${issue.path.join(".") || "guide"}: ${message}`;
      }),
    };
  }

  const topics: TopicGuide["topics"] = [];
  const errors: string[] = [];
  const questionErrors: string[] = [];
  const cleanTopics: TopicGuide["topics"] = [];
  for (const [index, written] of result.data.topics.entries()) {
    const topic = lastTry ? rescueQuestions(written, speechScript) : written;
    if (citesSuppliedSection(topic.source, sections)) {
      topics.push(topic);
      let clean = true;
      for (const [field, language] of [
        ["openingQuestion", speechScript],
        ["easierQuestion", speechScript],
        ["openerEnglish", "english"],
        ["easierQuestionEnglish", "english"],
      ] as const) {
        const question = topic[field];
        const fault = question === undefined ? undefined : questionFault(question, language, topic.name, !lastTry);
        if (fault) {
          questionErrors.push(`topics.${index}.${field}: ${fault}`);
          clean = false;
        }
      }
      if (clean) cleanTopics.push(topic);
    } else {
      errors.push(`topics.${index}.source: Use a section label and page number from the supplied PDF sections.`);
    }
  }
  if (topics.length < 3) {
    return { errors: ["topics: The guide must contain at least 3 topics with valid PDF citations.", ...errors, ...questionErrors] };
  }
  if (questionErrors.length) {
    // After repair, drop only the topics whose prepared questions still fail; they never reach a student.
    return lastTry && cleanTopics.length >= 3 ? { guide: { topics: cleanTopics } } : { errors: questionErrors };
  }
  return { guide: { topics } };
}

export function generateTopicGuide({ ai, model, speechScript = config.VIVA_SPEECH_SCRIPT }: TopicGuideDeps) {
  const instructions = buildGuideInstructions(speechScript);
  return async (input: TopicGuideInput) => {
    const validationIssues: string[][] = [];
    const complete = (guide: TopicGuide) => ({
      guide, model, promptVersion: GUIDE_PROMPT_VERSION, inputTruncated: input.truncated,
    });
    let usable: TopicGuide | undefined;
    for (let attempt = 0; attempt < 2; attempt++) {
      const response = await ai.responses.create({
        model,
        // More thinking took several minutes and did not give better guides.
        reasoning: { effort: "low" },
        instructions,
        input: JSON.stringify({ reference: input, repairErrors: validationIssues.at(-1) }),
        text: { format: outputFormat },
      });
      const result = validateGuide(response.output_text, input.sections, speechScript, attempt === 1);
      if ("guide" in result) {
        const checked = checkFollowUps(checkOpeners(result.guide, speechScript), speechScript, attempt === 0);
        if (!checked.repair || attempt === 1) return complete(checked.guide);
        usable = checked.guide;
        validationIssues.push(checked.errors);
      } else validationIssues.push(result.errors);
    }
    // The repair was worse than the first guide, which only lacked some follow-ups.
    if (usable) return complete(usable);
    throw new TopicGuideError(validationIssues);
  };
}
