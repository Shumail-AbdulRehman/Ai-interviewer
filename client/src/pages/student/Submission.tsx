import { useCallback, useEffect, useRef, useState } from "react";
import type { ChangeEvent } from "react";
import { Link, useParams } from "react-router-dom";
import { apiDelete, apiGet, apiPatch, apiPost, apiUpload, messageFor } from "@/api/platform.api";
import ConfirmDialog from "@/components/product/ConfirmDialog";

type File = { id: string; originalFilename: string; byteSize: number; mimeType: string };
type Detail = { status: string; assignment: { title: string; dueAt: string }; submission: { id: string; status: string; version: number; repositoryUrl: string | null; assets: File[] } | null };
const size = (bytes: number) => bytes < 1048576 ? `${Math.ceil(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;

export default function Submission() {
  const { id = "" } = useParams();
  const [data, setData] = useState<Detail>();
  const [repositoryUrl, setRepositoryUrl] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [working, setWorking] = useState(false);
  const [progress, setProgress] = useState<number | null>(null);
  const [fileToRemove, setFileToRemove] = useState<File | null>(null);
  const controller = useRef<AbortController | null>(null);
  const load = useCallback(async () => {
    setLoading(true);
    try { const response = await apiGet<{ data: Detail }>(`/student/assignments/${id}`); setData(response.data); setRepositoryUrl(response.data.submission?.repositoryUrl || ""); setError(""); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setLoading(false); }
  }, [id]);
  useEffect(() => { void load(); return () => controller.current?.abort(); }, [load]);
  const locked = !data || data.submission?.status === "LOCKED" || data.status === "COMPLETED" || data.status === "MISSED" || new Date() >= new Date(data.assignment.dueAt);
  const upload = async (event: ChangeEvent<HTMLInputElement>) => {
    const files = [...(event.target.files || [])]; if (!files.length) return;
    if (files.some(file => file.size > 10 * 1048576)) { setError("Each file must be 10 MB or smaller."); event.target.value = ""; return; }
    if (files.length + (data?.submission?.assets.length || 0) > 3) { setError("A solution can have at most three files. Remove one before adding more."); event.target.value = ""; return; }
    const total = files.reduce((sum, file) => sum + file.size, data?.submission?.assets.reduce((sum, file) => sum + file.byteSize, 0) || 0);
    if (total > 25 * 1048576) { setError("Your solution can total at most 25 MB."); event.target.value = ""; return; }
    const form = new FormData(); files.forEach(file => form.append("files", file));
    const abort = new AbortController(); controller.current = abort; setWorking(true); setProgress(0); setError(""); setNotice("");
    try { await apiUpload(`/student/assignments/${id}/submission/assets`, form, { signal: abort.signal, onProgress: setProgress }); setNotice("Files uploaded. Submit your solution when it is ready."); await load(); }
    catch (cause) { if (!abort.signal.aborted) setError(messageFor(cause)); else setNotice("Upload cancelled."); }
    finally { controller.current = null; setWorking(false); setProgress(null); event.target.value = ""; }
  };
  const remove = async () => {
    const file = fileToRemove;
    if (!file || !data?.submission || working) return;
    setWorking(true); setError(""); setNotice("");
    try { await apiDelete(`/student/assignments/${id}/submission/assets/${file.id}`, { expectedVersion: data.submission.version }); setFileToRemove(null); setNotice("File removed. Submit your updated solution when ready."); await load(); }
    catch (cause) { setFileToRemove(null); setError(messageFor(cause)); }
    finally { setWorking(false); }
  };
  const saveRepository = async () => {
    if (!data?.submission) return;
    setWorking(true); setError(""); setNotice("");
    try { await apiPatch(`/student/assignments/${id}/submission`, { repositoryUrl: repositoryUrl.trim() || null, expectedVersion: data.submission.version }); setNotice("Repository link saved. Submit your updated solution when ready."); await load(); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setWorking(false); }
  };
  const submit = async () => {
    setWorking(true); setError(""); setNotice("");
    try { await apiPost(`/student/assignments/${id}/submission/submit`); setNotice("Your solution is submitted. It will lock when an interview begins."); await load(); }
    catch (cause) { setError(messageFor(cause)); }
    finally { setWorking(false); }
  };
  const download = async (file: File) => {
    if (!data?.submission) return;
    try { const response = await apiGet<{ data: { url: string } }>(`/student/submissions/${data.submission.id}/assets/${file.id}/download`); window.location.assign(response.data.url); }
    catch (cause) { setError(messageFor(cause)); }
  };
  const stateLabel = data?.submission?.status === "LOCKED" ? "Locked" : data?.submission?.status === "SUBMITTED" ? "Submitted" : data?.submission?.assets.length ? "Uploaded draft" : "Draft";
  return <main className="ui-page ui-page-narrow"><Link to={`/student/assignments/${id}`} className="ui-link">← Back to assignment</Link><header className="mt-5 border-b border-[var(--ui-rule)] pb-6"><h1 className="ui-page-title">My solution</h1><p dir="auto" className="ui-meta mt-2">{data?.assignment.title || "Upload your files and submit when ready."}</p></header>
    {error && <div role="alert" className="ui-notice-error mt-6">{error} <button className="ui-link ml-2" onClick={() => void load()}>Reload latest version</button></div>}{notice && <p role="status" className="ui-notice mt-6">{notice}</p>}
    {loading && !data ? <div className="mt-8 h-64 animate-pulse bg-[var(--ui-subtle)]" role="status" aria-label="Loading solution" /> : data && <article className="ui-document mt-8 p-5 sm:p-8"><div className="flex flex-wrap items-start justify-between gap-3 border-b border-[var(--ui-rule)] pb-5"><div><h2 className="ui-section-title">Submission document</h2><p className="ui-meta mt-1">Due {new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date(data.assignment.dueAt))}</p></div><span className="ui-status">{stateLabel}</span></div>
      <section className="mt-7" aria-labelledby="solution-files"><div className="flex items-baseline justify-between gap-3"><h3 id="solution-files" className="text-base font-semibold">Files</h3><span className="ui-meta">{data.submission?.assets.length || 0} of 3 files</span></div><p className="ui-meta mt-2">PDF, DOCX, ZIP, text and source files. Up to 10 MB each, 25 MB total.</p>{!locked && <label className="mt-5 block text-sm font-semibold">Choose files to upload<input disabled={working || (data.submission?.assets.length || 0) >= 3} className="ui-field mt-2 block w-full text-sm disabled:opacity-50" type="file" multiple accept=".pdf,.docx,.zip,.txt,.md,.js,.ts,.tsx,.jsx,.py,.java,.c,.cpp,.cs,.json,.sql,.css" onChange={event => void upload(event)} /></label>}{progress !== null && <div className="mt-4 text-sm"><div className="flex justify-between gap-3"><span>{progress >= 100 ? "Processing uploaded files…" : "Uploading files…"}</span><span className="tabular-nums">{progress}%</span></div><progress max={100} value={progress} className="mt-2 w-full accent-[var(--ui-accent)]" /><button className="ui-link mt-2" onClick={() => controller.current?.abort()}>Cancel upload</button></div>}
        <ul className="mt-4 divide-y divide-[var(--ui-rule)] border-t border-[var(--ui-rule)]">{data.submission?.assets.map(file => <li key={file.id} className="flex flex-wrap items-center justify-between gap-3 py-4"><div className="min-w-0"><bdi className="block break-all text-sm font-semibold">{file.originalFilename}</bdi><span className="ui-meta mt-1 block">{size(file.byteSize)}</span></div><div className="flex gap-3"><button className="ui-link min-h-11" onClick={() => void download(file)}>Download</button>{!locked && <button disabled={working} className="min-h-11 text-sm font-semibold text-[var(--ui-danger)] disabled:opacity-50" onClick={() => setFileToRemove(file)}>Remove</button>}</div></li>)}</ul>{!data.submission?.assets.length && <p className="py-5 text-sm text-[var(--ui-secondary)]">No files uploaded yet.</p>}</section>
      <section className="mt-7 border-t border-[var(--ui-rule)] pt-6" aria-labelledby="repo-label"><h3 id="repo-label" className="text-base font-semibold">Repository link <span className="font-normal text-[var(--ui-muted)]">(optional)</span></h3><p className="ui-meta mt-2">Use an HTTPS GitHub or GitLab URL if your work has a repository.</p><label className="mt-4 block text-sm font-semibold">URL<input disabled={locked || working || !data.submission} type="url" value={repositoryUrl} onChange={event => setRepositoryUrl(event.target.value)} placeholder="https://github.com/you/project" className="ui-field mt-2 block w-full disabled:bg-[var(--ui-subtle)]" /></label>{!locked && data.submission && <button disabled={working || repositoryUrl === (data.submission.repositoryUrl || "")} className="ui-button-secondary mt-4 disabled:opacity-50" onClick={() => void saveRepository()}>Save link</button>}</section>
      <section className="mt-7 border-t border-[var(--ui-rule)] pt-6" aria-labelledby="submit-label"><h3 id="submit-label" className="text-base font-semibold">Submission</h3><p className="mt-2 text-sm leading-6 text-[var(--ui-secondary)]">{data.submission?.status === "LOCKED" ? "Your solution is locked because an interview began. Your files remain available to download." : data.submission?.status === "SUBMITTED" ? "Submitted. Changes before the deadline require you to submit again." : locked ? "The submission window is closed." : "Files are saved as a draft until you submit your solution."}</p>{data.submission && <p className="ui-meta mt-2">Version {data.submission.version}</p>}{!locked && data.submission?.status !== "SUBMITTED" && Boolean(data.submission?.assets.length) && <button disabled={working} onClick={() => void submit()} className="ui-button mt-5 disabled:opacity-50">{working ? "Working…" : "Submit solution"}</button>}</section>
    </article>}
    <ConfirmDialog open={!!fileToRemove} title="Remove this file?" description={fileToRemove ? `Remove ${fileToRemove.originalFilename} from your solution? You will need to submit your updated solution again.` : ""} confirmLabel="Remove file" cancelLabel="Keep file" busy={working} destructive onConfirm={() => void remove()} onCancel={() => setFileToRemove(null)} />
  </main>;
}
