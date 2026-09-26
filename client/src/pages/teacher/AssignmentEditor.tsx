import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent, FormEvent } from "react";
import { Link, useBlocker, useLocation, useNavigate, useParams } from "react-router-dom";
import { apiDelete, apiGet, apiPatch, apiPost, apiUpload, messageFor } from "@/api/platform.api";
import { classroomDateToIso, formatClassroomDate } from "@/lib/classroomTime";
import ConfirmDialog from "@/components/product/ConfirmDialog";
import { changedAssignmentFields, draftIssues, emptyBlueprint, normalizeBlueprint, questionTracks, rubricIssues, type DraftFields, type Objective, type RubricDimension, type QuestionTrack } from "@/lib/assignmentEditorModel";

type Asset = { id: string; originalFilename: string; byteSize?: number };
type Assignment = DraftFields & { classroomId: string; classroom: { name: string; timezone: string }; version: number; status: string; rubricReviewedRevision: number | null; assets: Asset[]; _count?: { participants: number } };
const steps = ["Details", "Materials", "Rubric", "Schedule", "Review"] as const;
const inputClass = "ui-field mt-2";
const stepButton = "min-h-11 px-3 py-2 text-left text-sm font-semibold transition-colors";

function freshDraft(zone: string): DraftFields {
  const now = new Date();
  return { title: "", instructions: "", interviewLanguage: "URDU_MIXED", opensAt: formatClassroomDate(now, zone), dueAt: formatClassroomDate(new Date(now.getTime() + 7 * 86400000), zone), targetDurationMinutes: 10, maxDurationMinutes: 15, blueprint: emptyBlueprint() };
}

export default function AssignmentEditor() {
  const { id, classroomId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();
  const [step, setStep] = useState(() => { const value = (location.state as { step?: number } | null)?.step; return typeof value === "number" && value >= 0 && value < steps.length ? value : 0; });
  const [initialForm, setInitialForm] = useState<DraftFields>(() => freshDraft("Asia/Karachi"));
  const [form, setForm] = useState<DraftFields>(initialForm);
  const [savedForm, setSavedForm] = useState<DraftFields | null>(null);
  const [zone, setZone] = useState("Asia/Karachi");
  const [ownerId, setOwnerId] = useState(classroomId || "");
  const [classroomName, setClassroomName] = useState("");
  const [activeStudents, setActiveStudents] = useState<number | null>(null);
  const [assets, setAssets] = useState<Asset[]>([]);
  const [version, setVersion] = useState(1);
  const [reviewedRevision, setReviewedRevision] = useState<number | null>(null);
  const [status, setStatus] = useState("DRAFT");
  const [busy, setBusy] = useState(false);
  const [loading, setLoading] = useState(!!id);
  const [error, setError] = useState("");
  const [saveState, setSaveState] = useState("Not saved");
  const [generationSummary, setGenerationSummary] = useState("");
  const [confirmation, setConfirmation] = useState<{ kind: "removeAsset" | "generate" | "reload"; assetId?: string } | null>(null);
  const [expandedObjective, setExpandedObjective] = useState<string | null>(null);
  const skipNextNavigationGuard = useRef(false);
  const readOnly = status !== "DRAFT";
  const dirty = Object.keys(changedAssignmentFields(form, savedForm ?? initialForm)).length > 0;
  const reviewed = !dirty && reviewedRevision === version;
  const blocker = useBlocker(({ currentLocation, nextLocation }) => {
    if (skipNextNavigationGuard.current) { skipNextNavigationGuard.current = false; return false; }
    return dirty && currentLocation.pathname !== nextLocation.pathname;
  });

  const load = useCallback(async (): Promise<boolean> => {
    if (!id) return false;
    try {
      const response = await apiGet<{ data: Assignment }>(`/assignments/${id}`);
      const item = response.data;
      const fields: DraftFields = { title: item.title, instructions: item.instructions || "", interviewLanguage: item.interviewLanguage, opensAt: formatClassroomDate(item.opensAt, item.classroom.timezone), dueAt: formatClassroomDate(item.dueAt, item.classroom.timezone), targetDurationMinutes: item.targetDurationMinutes, maxDurationMinutes: item.maxDurationMinutes, blueprint: normalizeBlueprint(item.blueprint) };
      setForm(fields); setSavedForm(fields); setZone(item.classroom.timezone); setOwnerId(item.classroomId); setClassroomName(item.classroom.name); setAssets(item.assets); setVersion(item.version); setReviewedRevision(item.rubricReviewedRevision); setStatus(item.status); setSaveState("Saved"); setExpandedObjective(null); setError("");
      return true;
    } catch (cause) { setError(messageFor(cause)); return false; }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { void load(); }, [load]);
  useEffect(() => {
    if (id || !classroomId) return;
    void apiGet<{ data: { classroom: { name: string; timezone: string } } }>(`/classrooms/${classroomId}`).then(result => { const nextZone = result.data.classroom.timezone; const schedule = freshDraft(nextZone); setZone(nextZone); setClassroomName(result.data.classroom.name); setInitialForm(schedule); setForm(previous => ({ ...previous, opensAt: schedule.opensAt, dueAt: schedule.dueAt })); }).catch(cause => setError(messageFor(cause)));
  }, [classroomId, id]);
  useEffect(() => {
    if (!ownerId) return;
    void apiGet<{ pagination: { total: number } }>(`/classrooms/${ownerId}/members?pageSize=1`).then(result => setActiveStudents(result.pagination.total)).catch(() => setActiveStudents(null));
  }, [ownerId]);
  useEffect(() => {
    if (!dirty) return;
    const beforeUnload = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ""; };
    window.addEventListener("beforeunload", beforeUnload);
    return () => window.removeEventListener("beforeunload", beforeUnload);
  }, [dirty]);

  const update = <K extends keyof DraftFields>(key: K, value: DraftFields[K]) => { setForm(previous => ({ ...previous, [key]: value })); setSaveState("Unsaved changes"); };
  const saveDraft = async (nextStep?: number): Promise<boolean> => {
    if (readOnly || busy) return false;
    setBusy(true); setError(""); setSaveState("Saving…");
    try {
      if (form.blueprint.learningObjectives.length && rubricIssues(form.blueprint).length) { setStep(2); throw new Error("Complete every objective and evidence level before saving the rubric."); }
      const common = { title: form.title.trim(), instructions: form.instructions, interviewLanguage: form.interviewLanguage, opensAt: classroomDateToIso(form.opensAt, zone), dueAt: classroomDateToIso(form.dueAt, zone), targetDurationMinutes: form.targetDurationMinutes, maxDurationMinutes: form.maxDurationMinutes, blueprint: form.blueprint };
      if (!id) {
        if (!classroomId) throw new Error("Choose a classroom before creating an assignment.");
        const response = await apiPost<{ data: { id: string } }>(`/classrooms/${classroomId}/assignments`, common);
        skipNextNavigationGuard.current = true;
        navigate(`/assignments/${response.data.id}/edit`, { state: { step: nextStep ?? step } });
        return true;
      }
      if (!savedForm) throw new Error("The draft is still loading.");
      const patch = changedAssignmentFields(form, savedForm);
      if (!Object.keys(patch).length) { setSaveState("Saved"); if (nextStep !== undefined) setStep(nextStep); return true; }
      const response = await apiPatch<{ data: { version: number } }>(`/assignments/${id}`, { ...patch, ...("opensAt" in patch ? { opensAt: common.opensAt } : {}), ...("dueAt" in patch ? { dueAt: common.dueAt } : {}), expectedVersion: version });
      setVersion(response.data.version); setReviewedRevision(null); setSavedForm(form); setSaveState("Saved");
      if (nextStep !== undefined) setStep(nextStep);
      return true;
    } catch (cause) { setError(messageFor(cause)); setSaveState("Save failed"); return false; }
    finally { setBusy(false); }
  };
  const goStep = async (next: number) => { if (next === step) return; if ((!id || dirty) && !readOnly) { await saveDraft(next); } else setStep(next); };
  const onSave = (event: FormEvent) => { event.preventDefault(); void saveDraft(); };
  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0]; event.target.value = "";
    if (!file || !id || dirty || readOnly) return;
    if (file.type !== "application/pdf" && !file.name.toLowerCase().endsWith(".pdf")) { setError("Choose a PDF assignment question file."); return; }
    setBusy(true); setError("");
    try { const data = new FormData(); data.append("assignmentPdf", file); await apiUpload(`/assignments/${id}/assets`, data); await load(); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setBusy(false); }
  };
  const download = async (assetId: string) => {
    if (!id) return;
    try { const response = await apiGet<{ data: { url: string } }>(`/assignments/${id}/assets/${assetId}/download`); window.location.assign(response.data.url); }
    catch (cause) { setError(messageFor(cause)); }
  };
  const removeAsset = async (assetId: string) => {
    if (!id || busy || dirty || readOnly) return;
    setBusy(true); setError("");
    try { await apiDelete(`/assignments/${id}/assets/${assetId}`, { expectedVersion: version }); await load(); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setBusy(false); }
  };
  const generate = async () => {
    if (!id || dirty || busy || readOnly) return;
    
    const previous = form.blueprint.learningObjectives.map(item => item.label);
    setBusy(true); setError("");
    try {
      await apiPost(`/assignments/${id}/blueprint/generate`);
      const reloaded = await load();
      if (!reloaded) return;
      setGenerationSummary(previous.length ? `Generated a new rubric. Previous criteria: ${previous.join(", ")}. Review every new criterion and objective before publishing.` : "Rubric generated. Review every criterion and objective before publishing.");
    } catch (cause) { setError(messageFor(cause)); }
    finally { setBusy(false); }
  };
  const review = async () => {
    if (!id || busy || dirty || readOnly) return;
    setBusy(true); setError("");
    try { await apiPost(`/assignments/${id}/blueprint/review`, { expectedVersion: version }); setReviewedRevision(version); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setBusy(false); }
  };
  let issues: ReturnType<typeof draftIssues>;
  try {
    issues = draftIssues({ ...form, opensAt: classroomDateToIso(form.opensAt, zone), dueAt: classroomDateToIso(form.dueAt, zone) }, assets.length, activeStudents, reviewed);
  } catch (cause) {
    issues = draftIssues({ ...form, opensAt: "invalid", dueAt: "invalid" }, assets.length, activeStudents, reviewed);
    issues.push({ step: 3, text: cause instanceof Error ? cause.message : "Choose a valid classroom date and time." });
  }
  const publish = async () => {
    if (!id || busy || dirty || issues.length || readOnly) return;
    setBusy(true); setError("");
    try { await apiPost(`/assignments/${id}/publish`); navigate(`/assignments/${id}/results`); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setBusy(false); }
  };
  const setCriterion = (index: number, key: keyof RubricDimension, value: string) => update("blueprint", { ...form.blueprint, rubric: form.blueprint.rubric.map((item, i) => i === index ? { ...item, [key]: value } : item) });
  const setObjective = <K extends keyof Objective>(index: number, key: K, value: Objective[K]) => update("blueprint", { ...form.blueprint, learningObjectives: form.blueprint.learningObjectives.map((item, i) => i === index ? { ...item, [key]: value } : item) });
  const toggleTrack = (track: QuestionTrack) => update("blueprint", { ...form.blueprint, questionTracks: form.blueprint.questionTracks.includes(track) ? form.blueprint.questionTracks.filter(item => item !== track) : [...form.blueprint.questionTracks, track] });
  const addPair = () => {
    const pairId = crypto.randomUUID();
    setForm(previous => ({ ...previous, blueprint: { ...previous.blueprint, rubric: [...previous.blueprint.rubric, { objectiveId: pairId, demonstrated: "", partial: "", insufficientEvidence: "" }], learningObjectives: [...previous.blueprint.learningObjectives, { id: pairId, label: "", description: "", weight: 1, required: true, requiredEvidence: [""] }] } }));
    setExpandedObjective(pairId);
    setSaveState("Unsaved changes");
  };
  const removePair = (pairId: string) => {
    setForm(previous => ({ ...previous, blueprint: { ...previous.blueprint, rubric: previous.blueprint.rubric.filter(item => item.objectiveId !== pairId), learningObjectives: previous.blueprint.learningObjectives.filter(item => item.id !== pairId) } }));
    setExpandedObjective(null);
    setSaveState("Unsaved changes");
  };

  const confirmAction = () => {
    if (!confirmation) return;
    if (confirmation.kind === "removeAsset" && confirmation.assetId) void removeAsset(confirmation.assetId).then(() => setConfirmation(null));
    if (confirmation.kind === "generate") void generate().then(() => setConfirmation(null));
    if (confirmation.kind === "reload") { void load(); setConfirmation(null); }
  };

  if (loading) return <main className="ui-page mx-auto max-w-[1200px]" role="status" aria-label="Loading assignment draft"><div className="h-10 w-80 animate-pulse bg-[var(--ui-subtle)]" /><div className="mt-10 h-96 animate-pulse bg-[var(--ui-subtle)]" /></main>;

  return <main className="ui-page mx-auto max-w-[1200px]">
    <nav aria-label="Breadcrumb" className="ui-meta mb-6"><Link className="ui-link" to="/">Classrooms</Link><span aria-hidden="true" className="mx-2">/</span><Link className="ui-link" to={ownerId ? `/classrooms/${ownerId}` : "/"}>{classroomName || "Classroom"}</Link><span aria-hidden="true" className="mx-2">/</span><span>{id ? form.title || "Assignment" : "New assignment"}</span></nav>
    <header className="flex flex-wrap items-start justify-between gap-4 border-b border-[var(--ui-rule)] pb-6">
      <div className="min-w-0"><h1 className="ui-page-title break-words" dir="auto">{id ? form.title || "Assignment editor" : "New assignment"}</h1><p className="ui-meta mt-3">{status === "DRAFT" ? "Draft" : status.toLowerCase()} · {zone}</p></div>
      <span role="status" className={`ui-status ${dirty || saveState === "Save failed" ? "text-[var(--ui-warning)]" : "text-[var(--ui-success)]"}`}>{busy ? "Saving…" : dirty ? "Unsaved changes" : saveState}</span>
    </header>
    <div className="mt-8 grid gap-8 lg:grid-cols-[180px_minmax(0,1fr)]">
      <nav aria-label="Assignment steps" className="flex max-w-full gap-1 overflow-x-auto border-b border-[var(--ui-rule)] lg:flex-col lg:overflow-visible lg:border-b-0">
        {steps.map((name, index) => <button key={name} type="button" className={`${stepButton} shrink-0 whitespace-nowrap border-b-2 lg:w-full lg:border-b-0 lg:border-l-2 ${step === index ? "border-[var(--ui-accent)] bg-[var(--ui-accent-soft)] text-[var(--ui-accent)]" : "border-transparent text-[var(--ui-secondary)] hover:bg-[var(--ui-subtle)]"}`} aria-current={step === index ? "step" : undefined} onClick={() => void goStep(index)}><span className="mr-3 tabular-nums text-[var(--ui-muted)]">{index + 1}</span>{name}</button>)}
      </nav>
      <form onSubmit={onSave} className="ui-document min-w-0 max-w-[760px] p-5 sm:p-8">
        <div className="border-b border-[var(--ui-rule)] pb-5"><p className="ui-meta">Step {step + 1} of 5</p><h2 className="ui-section-title mt-1">{steps[step]}</h2></div>
        {step === 0 && <div className="mt-7 space-y-7">
          <div><label htmlFor="assignment-title" className="block text-sm font-semibold">Assignment title <span aria-hidden="true">*</span></label><input id="assignment-title" className={inputClass} maxLength={180} required disabled={readOnly} value={form.title} onChange={event => update("title", event.target.value)} /><p className="ui-meta mt-2">Students see this title in their assignment list.</p></div>
          <div><label htmlFor="assignment-instructions" className="block text-sm font-semibold">Instructions</label><textarea id="assignment-instructions" className={inputClass} rows={8} maxLength={20000} disabled={readOnly} value={form.instructions} onChange={event => update("instructions", event.target.value)} placeholder="Describe what students should build and submit." /><p className="ui-meta mt-2">Include the deliverable and any constraints students should know before starting.</p></div>
          <div><label htmlFor="interview-language" className="block text-sm font-semibold">Interview language</label><select id="interview-language" className={inputClass} disabled={readOnly} value={form.interviewLanguage} onChange={event => update("interviewLanguage", event.target.value as DraftFields["interviewLanguage"])}><option value="URDU_MIXED">Pakistani Urdu with English technical terms</option><option value="ENGLISH">English</option></select></div>
        </div>}
        {step === 1 && <div className="mt-7"><p className="max-w-[65ch] text-[var(--ui-secondary)]">Upload one readable assignment question PDF, up to 10 MB. Replacing or removing it clears rubric review, so review the revised material before publishing.</p>
          {!id && <p className="ui-notice mt-5">Save the details step to enable PDF upload.</p>}
          {id && <><div className="mt-6 border-y border-[var(--ui-rule)]">{assets.length ? assets.map(asset => <div key={asset.id} className="flex flex-wrap items-center justify-between gap-4 py-4"><div className="min-w-0"><p className="break-all font-semibold"><bdi>{asset.originalFilename}</bdi></p><p className="ui-meta mt-1">{asset.byteSize ? `${(asset.byteSize / 1024 / 1024).toFixed(2)} MB · ` : ""}Private PDF</p></div><div className="flex gap-3"><button type="button" className="ui-button-quiet" onClick={() => void download(asset.id)}>Download</button>{!readOnly && <button type="button" disabled={busy || dirty} className="ui-button-quiet text-[var(--ui-danger)]" onClick={() => setConfirmation({ kind: "removeAsset", assetId: asset.id })}>Remove</button>}</div></div>) : <p className="py-5 text-[var(--ui-secondary)]">No PDF uploaded yet.</p>}</div>{!readOnly && <div className="mt-6"><label htmlFor="assignment-pdf" className="block text-sm font-semibold">Upload or replace PDF</label><input id="assignment-pdf" className="ui-field mt-2" type="file" accept="application/pdf,.pdf" disabled={busy || dirty} onChange={event => void upload(event)} /></div>}</>}
        </div>}
        {step === 2 && <div className="mt-7 space-y-8">
          <section aria-labelledby="rubric-intro"><div className="flex flex-wrap items-start justify-between gap-4"><div className="max-w-[65ch]"><h3 id="rubric-intro" className="text-lg font-semibold">What should the interview reveal?</h3><p className="mt-2 text-[var(--ui-secondary)]">Describe each learning objective, the evidence a student should give, and what different levels of understanding sound like.</p></div>{!readOnly && <button type="button" className="ui-button-secondary" disabled={!id || !assets.length || busy || dirty} onClick={() => form.blueprint.rubric.length ? setConfirmation({ kind: "generate" }) : void generate()}>{busy ? "Generating…" : form.blueprint.rubric.length ? "Regenerate draft rubric" : "Generate draft rubric"}</button>}</div>{generationSummary && <p role="status" className="ui-notice mt-5">{generationSummary}</p>}</section>
          {rubricIssues(form.blueprint).length > 0 && <div role="alert" className="ui-notice-error"><p className="font-semibold">Complete the rubric before review</p><ul className="mt-2 list-disc space-y-1 pl-5">{rubricIssues(form.blueprint).map(issue => <li key={issue}>{issue}</li>)}</ul></div>}
          <section aria-labelledby="objectives-heading" className="border-t border-[var(--ui-rule)] pt-6"><div className="flex flex-wrap items-center justify-between gap-4"><div><h3 id="objectives-heading" className="text-lg font-semibold">Objectives and evidence</h3><p className="ui-meta mt-1">{form.blueprint.learningObjectives.length} of 10 objectives</p></div>{!readOnly && <button type="button" disabled={form.blueprint.learningObjectives.length >= 10} className="ui-button-secondary" onClick={addPair}>Add objective</button>}</div>
            {form.blueprint.learningObjectives.length ? <div className="mt-5 divide-y divide-[var(--ui-rule)] border-t border-[var(--ui-rule)]">{form.blueprint.learningObjectives.map((objective, index) => { const criterion = form.blueprint.rubric.find(item => item.objectiveId === objective.id); const isOpen = expandedObjective === objective.id || (expandedObjective === null && index === 0); return <section key={objective.id} className="py-5"><button type="button" aria-expanded={isOpen} aria-controls={`objective-${objective.id}`} className="flex min-h-11 w-full items-center gap-3 text-left" onClick={() => setExpandedObjective(isOpen ? "" : objective.id)}><span className="w-7 shrink-0 tabular-nums text-lg font-semibold text-[var(--ui-accent)]">{index + 1}.</span><span className="min-w-0 flex-1 break-words font-semibold" dir="auto">{objective.label || "Untitled objective"}</span><span className="ui-meta shrink-0">Weight {objective.weight}</span><span aria-hidden="true" className="text-[var(--ui-muted)]">{isOpen ? "−" : "+"}</span></button>
              {isOpen && <div id={`objective-${objective.id}`} className="mt-5 space-y-5 pl-0 sm:pl-10"><div className="grid gap-5 sm:grid-cols-[minmax(0,1fr)_120px]"><label className="block text-sm font-semibold">Objective label<input className={inputClass} maxLength={200} disabled={readOnly} value={objective.label} onChange={event => setObjective(index, "label", event.target.value)} /></label><label className="block text-sm font-semibold">Weight (1–10)<input className={inputClass} type="number" min={1} max={10} disabled={readOnly} value={objective.weight} onChange={event => setObjective(index, "weight", Number(event.target.value))} /></label></div><label className="block text-sm font-semibold">What this objective covers<textarea className={inputClass} rows={3} maxLength={2000} disabled={readOnly} value={objective.description} onChange={event => setObjective(index, "description", event.target.value)} /></label><label className="flex min-h-11 items-center gap-3 text-sm font-semibold"><input type="checkbox" className="size-4 accent-[var(--ui-accent)]" disabled={readOnly} checked={objective.required} onChange={event => setObjective(index, "required", event.target.checked)} />Required objective</label><label className="block text-sm font-semibold">Required evidence <span className="font-normal text-[var(--ui-muted)]">(one item per line)</span><textarea className={inputClass} rows={4} maxLength={3000} disabled={readOnly} value={objective.requiredEvidence.join("\n")} onChange={event => setObjective(index, "requiredEvidence", event.target.value.split("\n"))} /></label>
                {criterion && <div className="border-t border-[var(--ui-rule)] pt-5"><h4 className="font-semibold">Evidence levels</h4><div className="mt-4 space-y-4"><label className="block text-sm font-semibold">Demonstrated<textarea className={inputClass} rows={3} maxLength={1200} disabled={readOnly} value={criterion.demonstrated} onChange={event => setCriterion(form.blueprint.rubric.indexOf(criterion), "demonstrated", event.target.value)} /></label><label className="block text-sm font-semibold">Partial<textarea className={inputClass} rows={3} maxLength={1200} disabled={readOnly} value={criterion.partial} onChange={event => setCriterion(form.blueprint.rubric.indexOf(criterion), "partial", event.target.value)} /></label><label className="block text-sm font-semibold">Insufficient evidence<textarea className={inputClass} rows={3} maxLength={1200} disabled={readOnly} value={criterion.insufficientEvidence} onChange={event => setCriterion(form.blueprint.rubric.indexOf(criterion), "insufficientEvidence", event.target.value)} /></label></div></div>}
                {!readOnly && <button type="button" className="ui-button-quiet text-[var(--ui-danger)]" onClick={() => removePair(objective.id)}>Remove objective</button>}
              </div>}
            </section>; })}</div> : <p className="mt-5 border-t border-[var(--ui-rule)] py-7 text-[var(--ui-secondary)]">No objectives yet. Generate a draft from the PDF or add one manually.</p>}
          </section>
          <fieldset className="border-t border-[var(--ui-rule)] pt-6"><legend className="font-semibold">Question tracks</legend><p className="mt-2 text-sm text-[var(--ui-secondary)]">Choose the kinds of questions the interviewer can ask.</p><div className="mt-4 flex flex-wrap gap-x-6 gap-y-2">{questionTracks.map(track => <label key={track} className="flex min-h-11 items-center gap-2 text-sm capitalize"><input type="checkbox" className="size-4 accent-[var(--ui-accent)]" disabled={readOnly} checked={form.blueprint.questionTracks.includes(track)} onChange={() => toggleTrack(track)} />{track.replace("-", " ")}</label>)}</div></fieldset>
          {!readOnly && <div className="border-t border-[var(--ui-rule)] pt-6"><p className="text-sm text-[var(--ui-secondary)]">Save this revision, then confirm you reviewed the rubric. Later edits or a PDF change require another review.</p><button type="button" disabled={!id || busy || dirty || !assets.length || rubricIssues(form.blueprint).length > 0 || reviewed} className="ui-button-secondary mt-4" onClick={() => void review()}>{reviewed ? "Current revision reviewed" : "Confirm rubric review"}</button></div>}
        </div>}
        {step === 3 && <div className="mt-7"><p className="text-[var(--ui-secondary)]">All times use the classroom time zone: <strong>{zone}</strong>. Students may submit and start during this window. An activated interview can finish on its own session clock.</p><div className="mt-6 grid gap-6 sm:grid-cols-2"><label className="block text-sm font-semibold">Opens ({zone})<input className={inputClass} type="datetime-local" disabled={readOnly} value={form.opensAt} onChange={event => update("opensAt", event.target.value)} /></label><label className="block text-sm font-semibold">Due ({zone})<input className={inputClass} type="datetime-local" disabled={readOnly} value={form.dueAt} onChange={event => update("dueAt", event.target.value)} /></label><label className="block text-sm font-semibold">Target minutes<select className={inputClass} disabled={readOnly} value={form.targetDurationMinutes} onChange={event => update("targetDurationMinutes", Number(event.target.value))}>{[8, 9, 10, 11, 12, 13, 14, 15].map(value => <option key={value} value={value}>{value}</option>)}</select></label><label className="block text-sm font-semibold">Maximum minutes<select className={inputClass} disabled={readOnly} value={form.maxDurationMinutes} onChange={event => update("maxDurationMinutes", Number(event.target.value))}>{[10, 11, 12, 13, 14, 15].map(value => <option key={value} value={value}>{value}</option>)}</select></label></div><p className="mt-7 border-t border-[var(--ui-rule)] pt-5 text-sm leading-7 text-[var(--ui-secondary)]">Opens {form.opensAt.replace("T", " ")} and closes {form.dueAt.replace("T", " ")} ({zone}). Interviews target {form.targetDurationMinutes} minutes and may run up to {form.maxDurationMinutes} minutes.</p></div>}
        {step === 4 && <div className="mt-7"><p className="max-w-[65ch] text-[var(--ui-secondary)]">Publishing sends this reviewed assignment to approved students. Material, instructions, rubric, language, and schedule then become read only.</p><dl className="mt-7 divide-y divide-[var(--ui-rule)] border-y border-[var(--ui-rule)] text-sm"><div className="flex justify-between gap-4 py-3"><dt className="text-[var(--ui-secondary)]">Classroom</dt><dd className="text-right font-semibold">{classroomName || "Loading classroom…"}</dd></div><div className="flex justify-between gap-4 py-3"><dt className="text-[var(--ui-secondary)]">Approved students</dt><dd className="font-semibold tabular-nums">{activeStudents === null ? "Could not verify" : activeStudents}</dd></div><div className="flex justify-between gap-4 py-3"><dt className="text-[var(--ui-secondary)]">Material</dt><dd className="min-w-0 break-all text-right font-semibold">{assets[0]?.originalFilename || "Missing PDF"}</dd></div><div className="flex justify-between gap-4 py-3"><dt className="text-[var(--ui-secondary)]">Revision</dt><dd className="font-semibold tabular-nums">{version}</dd></div><div className="flex justify-between gap-4 py-3"><dt className="text-[var(--ui-secondary)]">Rubric review</dt><dd className="text-right font-semibold">{reviewed ? "Current revision reviewed" : "Review required"}</dd></div><div className="flex justify-between gap-4 py-3"><dt className="text-[var(--ui-secondary)]">Schedule</dt><dd className="max-w-[60%] text-right font-semibold">{form.opensAt.replace("T", " ")} to {form.dueAt.replace("T", " ")} · {zone}</dd></div></dl>{issues.length ? <div className="ui-notice-error mt-6"><h3 className="font-semibold">Before publishing</h3><ul className="mt-3 space-y-2">{issues.map((issue, index) => <li key={index}><button type="button" className="ui-link text-left" onClick={() => void goStep(issue.step)}>{issue.text} → {steps[issue.step]}</button></li>)}</ul></div> : <p className="ui-notice mt-6">Ready to publish to {activeStudents} approved students.</p>}{id && !readOnly && <button type="button" disabled={busy || dirty || issues.length > 0 || activeStudents === null} className="ui-button mt-6" onClick={() => void publish()}>Publish assignment</button>}</div>}
        {error && <p role="alert" className="ui-notice-error mt-6">{error} {id && <button type="button" className="ui-link ml-2" onClick={() => dirty ? setConfirmation({ kind: "reload" }) : void load()}>Reload draft</button>}</p>}
        {dirty && <p role="status" className="mt-5 text-sm text-[var(--ui-warning)]">Unsaved changes. Save before uploading, generating, reviewing, or publishing.</p>}
        <footer className="mt-9 flex flex-wrap items-center justify-between gap-4 border-t border-[var(--ui-rule)] pt-6"><div className="flex flex-wrap gap-2">{step > 0 && <button type="button" className="ui-button-quiet" onClick={() => void goStep(step - 1)}>Back</button>}{step < 4 && <button type="button" className="ui-button" onClick={() => void goStep(step + 1)}>{dirty || !id ? "Save and continue" : "Continue"}</button>}</div>{readOnly ? <div className="flex flex-wrap gap-3">{id && <Link className="ui-button-secondary" to={`/assignments/${id}/results`}>View results</Link>}</div> : <button type="submit" disabled={busy || !dirty} className="ui-button-secondary">{busy ? "Saving…" : id ? "Save draft" : "Create draft"}</button>}</footer>
      </form>
    </div>
    <ConfirmDialog open={blocker.state === "blocked"} title="Leave this assignment?" description="Your unsaved changes will be lost." confirmLabel="Leave without saving" destructive onConfirm={() => { if (blocker.state === "blocked") blocker.proceed(); }} onCancel={() => { if (blocker.state === "blocked") blocker.reset(); }} />
    <ConfirmDialog open={Boolean(confirmation)} title={confirmation?.kind === "removeAsset" ? "Remove this PDF?" : confirmation?.kind === "generate" ? "Replace the current rubric?" : "Discard unsaved changes?"} description={confirmation?.kind === "removeAsset" ? "Removing the PDF clears the generated rubric and review." : confirmation?.kind === "generate" ? "The current objectives and evidence will be replaced by a new generated draft. Review the result before publishing." : "Your unsaved edits will be lost when this draft reloads."} confirmLabel={confirmation?.kind === "removeAsset" ? "Remove PDF" : confirmation?.kind === "generate" ? "Regenerate rubric" : "Reload draft"} busy={busy} destructive onConfirm={confirmAction} onCancel={() => setConfirmation(null)} />
  </main>;
}
