export const questionTracks = ["implementation", "debugging", "edge-case", "testing", "tradeoff"] as const;
export type QuestionTrack = typeof questionTracks[number];
export type Objective = { id: string; label: string; description: string; weight: number; required: boolean; requiredEvidence: string[] };
export type RubricDimension = { objectiveId: string; demonstrated: string; partial: string; insufficientEvidence: string };
export type Blueprint = { schemaVersion: 1; learningObjectives: Objective[]; rubric: RubricDimension[]; questionTracks: QuestionTrack[] };
export type DraftFields = { title: string; instructions: string; interviewLanguage: "URDU_MIXED" | "ENGLISH"; opensAt: string; dueAt: string; targetDurationMinutes: number; maxDurationMinutes: number; blueprint: Blueprint };

export function emptyBlueprint(): Blueprint {
  return { schemaVersion: 1, learningObjectives: [], rubric: [], questionTracks: [] };
}

export function normalizeBlueprint(value: unknown): Blueprint {
  if (!value || typeof value !== "object" || Array.isArray(value)) return emptyBlueprint();
  const source = value as Record<string, unknown>;
  if (source.schemaVersion !== 1) return emptyBlueprint();
  const learningObjectives = Array.isArray(source.learningObjectives) ? source.learningObjectives.filter((item): item is Objective => {
    if (!item || typeof item !== "object") return false;
    const objective = item as Record<string, unknown>;
    return typeof objective.id === "string" && typeof objective.label === "string" && typeof objective.description === "string" && typeof objective.weight === "number" && typeof objective.required === "boolean" && Array.isArray(objective.requiredEvidence) && objective.requiredEvidence.every(evidence => typeof evidence === "string");
  }) : [];
  const rubric = Array.isArray(source.rubric) ? source.rubric.filter((item): item is RubricDimension => {
    if (!item || typeof item !== "object") return false;
    const criterion = item as Record<string, unknown>;
    return typeof criterion.objectiveId === "string" && typeof criterion.demonstrated === "string" && typeof criterion.partial === "string" && typeof criterion.insufficientEvidence === "string";
  }) : [];
  const questionTracksValue = Array.isArray(source.questionTracks) ? source.questionTracks.filter((item): item is QuestionTrack => typeof item === "string" && questionTracks.some(track => track === item)) : [];
  return { schemaVersion: 1, learningObjectives, rubric, questionTracks: questionTracksValue };
}

export function changedAssignmentFields(current: DraftFields, saved: DraftFields): Partial<DraftFields> {
  const changes: Partial<DraftFields> = {};
  for (const key of Object.keys(current) as Array<keyof DraftFields>) {
    if (JSON.stringify(current[key]) !== JSON.stringify(saved[key])) Object.assign(changes, { [key]: current[key] });
  }
  return changes;
}

export function objectivesMatchRubric(fields: Pick<DraftFields, "blueprint">): boolean {
  const objectiveIds = fields.blueprint.learningObjectives.map(item => item.id);
  const criterionIds = fields.blueprint.rubric.map(item => item.objectiveId);
  return objectiveIds.length > 0 && objectiveIds.length === criterionIds.length && new Set(objectiveIds).size === objectiveIds.length && new Set(criterionIds).size === criterionIds.length && criterionIds.every(id => objectiveIds.includes(id));
}

export function rubricIssues(blueprint: Blueprint): string[] {
  const issues: string[] = [];
  if (!blueprint.learningObjectives.length || blueprint.learningObjectives.length > 10) issues.push("Add between 1 and 10 learning objectives.");
  if (!objectivesMatchRubric({ blueprint })) issues.push("Link exactly one rubric criterion to each different learning objective.");
  if (blueprint.learningObjectives.some(item => !item.label.trim() || !item.description.trim() || !Number.isInteger(item.weight) || item.weight < 1 || item.weight > 10)) issues.push("Give every objective a label, description, and weight from 1 to 10.");
  if (blueprint.learningObjectives.some(item => item.requiredEvidence.length === 0 || item.requiredEvidence.some(evidence => !evidence.trim()))) issues.push("Add at least one observable evidence item for every objective.");
  if (blueprint.learningObjectives.some(item => item.requiredEvidence.length > 8 || item.requiredEvidence.some(evidence => evidence.length > 300) || new Set(item.requiredEvidence.map(evidence => evidence.trim().toLowerCase())).size !== item.requiredEvidence.length)) issues.push("Use up to eight different evidence items, each at most 300 characters.");
  if (blueprint.learningObjectives.some(item => item.label.length > 200 || item.description.length > 2000)) issues.push("Shorten objective labels or descriptions to fit their limits.");
  if (blueprint.rubric.some(item => !item.demonstrated.trim() || !item.partial.trim() || !item.insufficientEvidence.trim())) issues.push("Describe demonstrated, partial, and insufficient evidence for every objective.");
  if (blueprint.rubric.some(item => item.demonstrated.length > 1200 || item.partial.length > 1200 || item.insufficientEvidence.length > 1200)) issues.push("Keep each evidence level under 1,200 characters.");
  if (!blueprint.questionTracks.length || new Set(blueprint.questionTracks).size !== blueprint.questionTracks.length) issues.push("Select at least one different question track.");
  return issues;
}

export function draftIssues(fields: DraftFields, assetCount: number, activeStudents: number | null, reviewed: boolean): Array<{ step: number; text: string }> {
  const issues: Array<{ step: number; text: string }> = [];
  if (fields.title.trim().length < 2) issues.push({ step: 0, text: "Add a title of at least two characters." });
  if (!assetCount) issues.push({ step: 1, text: "Upload a readable assignment-question PDF." });
  for (const text of rubricIssues(fields.blueprint)) issues.push({ step: 2, text });
  const opens = Date.parse(fields.opensAt); const due = Date.parse(fields.dueAt);
  if (!Number.isFinite(opens) || !Number.isFinite(due) || opens >= due || due <= Date.now()) issues.push({ step: 3, text: "Choose an opening time before a future due time." });
  if (fields.targetDurationMinutes > fields.maxDurationMinutes) issues.push({ step: 3, text: "Target duration must not exceed the maximum." });
  if (activeStudents === 0) issues.push({ step: 4, text: "Approve at least one student in this classroom." });
  if (!reviewed) issues.push({ step: 4, text: "Confirm the current rubric review." });
  return issues;
}
