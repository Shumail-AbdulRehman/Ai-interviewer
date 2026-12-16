import type { LiveMove } from "../src/viva/contracts/liveTurn.js";
import type { MarkingResult } from "../src/viva/contracts/marking.js";
import type { TopicGuide } from "../src/viva/contracts/topicGuide.js";
import type { TranscriptMessage } from "../src/viva/quotes.js";

export function buildTopicGuide(): TopicGuide {
  return {
    topics: [
      {
        id: "tombstones",
        name: "Deletion with tombstones",
        kind: "core",
        source: { section: "Section 3", page: 4 },
        understandingPoints: [
          { id: "empty-slot", text: "Why emptying a slot breaks later searches" },
          { id: "tombstone-rules", text: "How search and insert treat a tombstone" },
          { id: "predict-search", text: "Predict what a search returns after a delete" },
        ],
        reasoningChecks: ["Trace a search for a colliding key after deleting the key ahead of it."],
        wrongBeliefs: [
          { id: "delete-to-empty", text: "Deleting just sets the slot to empty", wouldPredict: "The next key can still be found." },
          { id: "search-whole-table", text: "The search checks the whole table anyway", wouldPredict: "An empty slot cannot break a search." },
        ],
        probeIdeas: [{ kind: "predict_outcome", text: "A and C start at the same index. After deleting A, where does the search for C stop?" }],
        modelExplanation: "Search stops at a truly empty slot. A tombstone records that the probe chain may continue. Insertion can reuse a tombstone after checking for an existing copy of the key.",
        openingQuestion: "Linear probing table se ek key delete karni ho to aap kya karenge?",
      },
      {
        id: "resizing",
        name: "Load factor and resizing",
        kind: "core",
        source: { section: "Section 2", page: 3 },
        understandingPoints: [
          { id: "load-definition", text: "What load factor measures" },
          { id: "load-performance", text: "Why performance drops as load rises" },
          { id: "rehash", text: "Why every key must be rehashed after resizing" },
        ],
        reasoningChecks: ["Compute the index of the same hash before and after doubling capacity."],
        wrongBeliefs: [
          { id: "keep-index", text: "Keys keep their index in the bigger array", wouldPredict: "A lookup with the new modulo still starts at the old index." },
          { id: "resize-when-full", text: "Resize only when the table is completely full", wouldPredict: "A nearly full table still has short probe paths." },
        ],
        probeIdeas: [{ kind: "apply_case", text: "Where does a key with hash 13 go with capacities 8 and 16?" }],
        modelExplanation: "Load factor is the number of stored keys divided by capacity. As an open-addressed table fills, probes usually get longer. After resizing, indexing and probing use the new capacity, so keys must be reinserted.",
        openingQuestion: "Load factor kya hai, aur resize kab karna chahiye?",
      },
      {
        id: "collision-resolution",
        name: "Chaining vs open addressing",
        kind: "core",
        source: { section: "Section 2", page: 2 },
        understandingPoints: [
          { id: "collision-storage", text: "How each strategy stores colliding keys" },
          { id: "collision-tradeoffs", text: "The trade-offs in memory and at high load" },
        ],
        reasoningChecks: ["Show where a third colliding key would go with each strategy."],
        wrongBeliefs: [{ id: "unlimited-probing", text: "Open addressing never runs out of space", wouldPredict: "Inserts succeed even with every slot occupied." }],
        probeIdeas: [{ kind: "compare", text: "Compare a new insertion in a full table using chaining and linear probing." }],
        modelExplanation: "Chaining keeps colliding keys together in a bucket. Open addressing places each key in the table and probes for a usable slot. Chaining can exceed a load factor of one, while open addressing needs room to place new keys.",
        openingQuestion: "Collision handle karne ke do tareeqe kaun se hain, aur farq kya hai?",
      },
      {
        id: "hash-functions",
        name: "Hash functions",
        kind: "core",
        source: { section: "Section 1", page: 1 },
        understandingPoints: [
          { id: "hash-distribution", text: "What a good hash function does" },
          { id: "hash-modulo", text: "Why table size and modulo matter" },
        ],
        reasoningChecks: ["Explain what happens if all hashes share a factor with the capacity."],
        wrongBeliefs: [{ id: "any-number", text: "Any function that returns a number is fine", wouldPredict: "A constant hash works as well as an evenly distributed hash." }],
        probeIdeas: [{ kind: "counterexample", text: "What if the hash function returns zero for every key?" }],
        modelExplanation: "A hash function consistently maps a key to a number. Reducing the hash modulo the capacity produces a valid index. A good distribution keeps collisions low, and a poor interaction with capacity can concentrate keys in a few slots.",
        openingQuestion: "Hash function ka main kaam kya hota hai?",
      },
      {
        id: "clustering",
        name: "Primary clustering",
        kind: "extra",
        source: { section: "Section 3", page: 5 },
        understandingPoints: [
          { id: "cluster-growth", text: "Why runs form and grow in linear probing" },
          { id: "cluster-cost", text: "How runs slow inserts and searches" },
        ],
        reasoningChecks: ["Compare the cost of inserting at the start of a long run and in an empty region."],
        wrongBeliefs: [{ id: "only-when-full", text: "Clusters only appear when the table is nearly full", wouldPredict: "A large run cannot form in a mostly empty table." }],
        probeIdeas: [{ kind: "ask_why", text: "Why does an existing run make the next key more likely to extend it?" }],
        modelExplanation: "Keys that hash anywhere inside a run probe to its end, extending it. Longer runs attract more keys. Both unsuccessful searches and insertions can pass through many occupied slots.",
        openingQuestion: "Linear probing mein clusters kyun bante hain?",
      },
    ],
  };
}

const followUps: Record<string, [roman: string, english: string]> = {
  "empty-slot": ["Delete ke baad slot khali chhorne se agli key ka kya hota hai?", "What happens to the next key if you simply empty a slot?"],
  "tombstone-rules": ["Insert karte waqt tombstone mile to kya karenge?", "What should an insert do when it meets a tombstone?"],
  "predict-search": ["Agar key A delete ho jaye, to C dhoondne par kya milega?", "If A is removed, what will looking for C give you?"],
  "load-definition": ["Aath slots mein do keys hon to load factor kya hoga?", "How would you calculate the load factor of a small table?"],
  "load-performance": ["Load factor 0.9 ho to insert par kya asar parta hai?", "What happens to an insert when the load factor reaches 0.9?"],
  rehash: ["Capacity 8 se 16 ho to purani key kahan jayegi?", "When capacity goes from 8 to 16, where does an old key go?"],
  "collision-storage": ["Do keys ek hi index par aayein to chaining kya karti hai?", "Where does chaining put a second key with the same index?"],
  "collision-tradeoffs": ["Table bharne lage to chaining aur probing mein kya farq aata hai?", "How do chaining and probing behave differently as a table fills?"],
  "hash-distribution": ["Hash function har key par zero de to kya hoga?", "What happens if a hash function returns zero for every key?"],
  "hash-modulo": ["Capacity 10 ho aur sab hashes even hon to kya hoga?", "What happens when the capacity is 10 and every hash is even?"],
  "cluster-growth": ["Teen bhare slots ke saath nayi key aaye to kya hota hai?", "Why might three occupied slots soon become four?"],
  "cluster-cost": ["Lambi run ke shuru mein insert karna ho to kya karna parta hai?", "What must an insert do when it starts at a long run?"],
};

/** The same guide with the prepared follow-ups that new guides have for every understanding point. */
export function withFollowUps<T extends { topics: TopicGuide["topics"] }>(guide: T) {
  return {
    ...guide,
    topics: guide.topics.map(topic => ({
      ...topic,
      understandingPoints: topic.understandingPoints.map(point => {
        const [followUp, followUpEnglish] = followUps[point.id];
        return { ...point, followUp, followUpEnglish };
      }),
    })),
  };
}

export type FixtureMessage = TranscriptMessage & { topicId: string; move: LiveMove | null };

const deleteClaim = "Slot ko empty kar do";
const correction = "C nahi milegi kyun ke search empty slot pe rukti hai";
const loadDefinition = "Load factor keys divided by capacity hai";

export function buildTranscript(): FixtureMessage[] {
  return [
    { sequence: 1, role: "ASSISTANT", topicId: "tombstones", move: null, content: "Linear probing table se ek key delete karni ho to aap kya karenge?" },
    { sequence: 2, role: "USER", topicId: "tombstones", move: null, content: `${deleteClaim}, search phir bhi chalti rahegi.` },
    { sequence: 3, role: "ASSISTANT", topicId: "tombstones", move: "test_claim", content: "Ab C search karein. Empty slot pe pohanch kar kya hoga?" },
    { sequence: 4, role: "USER", topicId: "tombstones", move: null, content: `${correction}. Tombstone lagana chahiye.` },
    { sequence: 5, role: "ASSISTANT", topicId: "resizing", move: null, content: "Load factor kya hai, aur resize kab karna chahiye?" },
    { sequence: 6, role: "USER", topicId: "resizing", move: null, content: `${loadDefinition}.` },
  ];
}

export function buildMarkingResult(): MarkingResult {
  return {
    schemaVersion: 4,
    summary: "The student corrected their search prediction and stated the load-factor rule.",
    topics: [
      {
        topicId: "tombstones",
        points: [
          { pointId: "empty-slot", status: "contradicted", correctedLater: true, evidence: [{ answerSequence: 4, text: correction }] },
          { pointId: "tombstone-rules", status: "stated_only", correctedLater: false, evidence: [{ answerSequence: 4, text: "Tombstone lagana chahiye" }] },
          { pointId: "predict-search", status: "shown_with_reasoning", correctedLater: false, evidence: [{ answerSequence: 4, text: correction }] },
        ],
        wrongStatements: [{
          answerSequence: 2,
          quote: deleteClaim,
          matchesPointId: null,
          matchesWrongBeliefId: "delete-to-empty",
          why: "An empty slot terminates the search before it reaches a later colliding key.",
          correctIdea: "Leave a tombstone so searches keep probing past the deleted key.",
          exposedByQuestionSequence: 3,
        }],
        finding: "The student initially deleted to empty but corrected the search prediction after the probe.",
        confidence: "high",
      },
      {
        topicId: "resizing",
        points: [
          { pointId: "load-definition", status: "stated_only", correctedLater: false, evidence: [{ answerSequence: 6, text: loadDefinition }] },
          { pointId: "load-performance", status: "not_shown", correctedLater: false, evidence: [] },
          { pointId: "rehash", status: "not_shown", correctedLater: false, evidence: [] },
        ],
        wrongStatements: [],
        finding: "The student defined load factor without explaining when or why to resize.",
        confidence: "medium",
      },
    ],
  };
}
