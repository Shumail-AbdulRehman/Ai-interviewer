let draft: { id: string; cvText: string } | null = null;
export function createInterviewDraft(id: string, cvText: string) {
  draft = { id, cvText };
  return draft.id;
}
export function getInterviewDraft(id?: string) {
  return draft?.id === id ? draft : null;
}
export function clearInterviewDraft() { draft = null; }
