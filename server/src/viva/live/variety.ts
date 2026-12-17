import { createHash } from "node:crypto";
import type { TopicGuide } from "../contracts/topicGuide.js";

/** Who the questions are drawn for. The same values always give the same questions, so a reconnect changes nothing. */
export type VarietySeed = {
  seed: string;
  /** 0 for the first attempt. A retake starts with another question. */
  round: number;
};

const angles = ["ask_why", "apply_case", "predict_outcome", "counterexample", "compare"] as const;
export type Angle = typeof angles[number];

const scenes = [
  "a small shop", "a school library", "a kitchen at home", "a bus stop", "a cricket match", "a mobile phone",
  "a hospital desk", "a wedding", "a parking area", "a food delivery", "a bank counter", "a classroom",
] as const;

const draw = (text: string) => createHash("sha256").update(text).digest().readUInt32BE();

function mixed<T>(items: readonly T[], seed: string, name: (item: T) => string): T[] {
  return items.map(item => ({ item, rank: draw(`${seed}:${name(item)}`) })).sort((a, b) => a.rank - b.rank).map(({ item }) => item);
}

/** Every student gets every core topic, in their own order, and then the extra topics. */
export function topicOrder({ topics }: TopicGuide, { seed }: VarietySeed): string[] {
  return (["core", "extra"] as const).flatMap(kind =>
    mixed(topics.filter(topic => topic.kind === kind).map(topic => topic.id), `${seed}:order`, id => id));
}

/** Which of a topic's first questions this student hears. */
export const openerIndex = ({ seed, round }: VarietySeed, topicId: string, versions: number) => (draw(`${seed}:${topicId}`) + round) % versions;

/** The kind of follow-up to prefer for a topic's next question. It never repeats straight away. */
export function angleFor({ seed, round }: VarietySeed, topicId: string, questionsAsked: number): Angle {
  return mixed(angles, `${seed}:${round}:${topicId}:angle`, angle => angle)[questionsAsked % angles.length];
}

/** An everyday place for examples, one for each topic. */
export const sceneFor = ({ seed, round }: VarietySeed, topicId: string): string => scenes[draw(`${seed}:${round}:${topicId}:scene`) % scenes.length];
