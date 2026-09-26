import { useState } from "react";
import type { FormEvent } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { apiPost, messageFor } from "@/api/platform.api";

export default function ClassroomCreate() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [description, setDescription] = useState("");
  const [timezone, setTimezone] = useState("Asia/Karachi");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      const response = await apiPost<{ data: { id: string } }>("/classrooms", {
        name,
        courseCode: courseCode || undefined,
        description: description || undefined,
        timezone,
      });
      void queryClient.invalidateQueries({ queryKey: ["classrooms"] });
      navigate(`/classrooms/${response.data.id}`);
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="ui-page mx-auto max-w-[760px]">
      <nav aria-label="Breadcrumb" className="ui-meta mb-7">
        <Link className="ui-link" to="/">Classrooms</Link><span aria-hidden="true" className="mx-2">/</span><span>New classroom</span>
      </nav>
      <header className="mb-8 border-b border-[var(--ui-rule)] pb-7">
        <h1 className="ui-page-title">Create a classroom</h1>
        <p className="mt-3 max-w-[65ch] text-[var(--ui-secondary)]">Set up a space for your students and assignments. You can invite students once it is created.</p>
      </header>
      <form onSubmit={submit} className="max-w-[640px] space-y-7">
        <div>
          <label htmlFor="class-name" className="block text-sm font-semibold">Classroom name <span aria-hidden="true">*</span></label>
          <input id="class-name" required maxLength={120} className="ui-field mt-2" value={name} onChange={event => setName(event.target.value)} placeholder="Software engineering lab" />
        </div>
        <div>
          <label htmlFor="course-code" className="block text-sm font-semibold">Course code <span className="font-normal text-[var(--ui-muted)]">(optional)</span></label>
          <input id="course-code" maxLength={50} className="ui-field mt-2" value={courseCode} onChange={event => setCourseCode(event.target.value)} placeholder="SE-301" />
          <p className="ui-meta mt-2">A short code helps students recognize the course.</p>
        </div>
        <div>
          <label htmlFor="class-description" className="block text-sm font-semibold">Description <span className="font-normal text-[var(--ui-muted)]">(optional)</span></label>
          <textarea id="class-description" rows={4} maxLength={4000} className="ui-field mt-2" value={description} onChange={event => setDescription(event.target.value)} placeholder="What students should know about this classroom" />
        </div>
        <div>
          <label htmlFor="class-timezone" className="block text-sm font-semibold">Classroom time zone</label>
          <select id="class-timezone" value={timezone} onChange={event => setTimezone(event.target.value)} className="ui-field mt-2">
            <option value="Asia/Karachi">Pakistan (Asia/Karachi)</option>
            <option value="UTC">UTC</option>
            <option value="Asia/Dubai">Dubai (Asia/Dubai)</option>
            <option value="Europe/London">London (Europe/London)</option>
            <option value="America/New_York">New York (America/New_York)</option>
          </select>
          <p className="ui-meta mt-2">Assignment opening and due times use this time zone.</p>
        </div>
        {error && <p role="alert" className="ui-notice-error">{error}</p>}
        <div className="flex flex-wrap items-center gap-4 border-t border-[var(--ui-rule)] pt-6">
          <button type="submit" disabled={busy} className="ui-button">{busy ? "Creating…" : "Create classroom"}</button>
          <Link to="/" className="ui-button-quiet">Cancel</Link>
        </div>
      </form>
    </main>
  );
}
