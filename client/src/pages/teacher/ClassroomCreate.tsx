import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { apiPost, messageFor } from "@/api/platform.api";
import { Button, Notice, Page, PageTop } from "@/components/viva/ui";
import { vivaKeys } from "@/lib/vivaQueryKeys";
import { vivaRoutes } from "@/lib/vivaRoutes";

export default function ClassroomCreate() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [name, setName] = useState("");
  const [courseCode, setCourseCode] = useState("");
  const [description, setDescription] = useState("");
  const [timezone, setTimezone] = useState("Asia/Karachi");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event: React.SyntheticEvent) => {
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
      await queryClient.invalidateQueries({ queryKey: vivaKeys.courses() });
      void navigate(vivaRoutes.course(response.data.id));
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Page>
      <PageTop back={{ label: "All courses", to: vivaRoutes.teacher() }} />
      <h1 tabIndex={-1}>New course</h1>
      <p className="lead">You can invite students as soon as it exists.</p>
      <form onSubmit={submit} className="mt-8 max-w-[520px]">
        <div className="field">
          <label htmlFor="class-name">Course name</label>
          <input className="in" id="class-name" required maxLength={120} value={name} onChange={event => setName(event.target.value)} placeholder="Data Structures" />
        </div>
        <div className="field">
          <label htmlFor="course-code">Course code <span className="font-normal text-ink-3">(optional)</span></label>
          <input className="in" id="course-code" maxLength={50} value={courseCode} onChange={event => setCourseCode(event.target.value)} placeholder="CS-212" />
        </div>
        <div className="field">
          <label htmlFor="class-description">Description <span className="font-normal text-ink-3">(optional)</span></label>
          <textarea className="in" id="class-description" rows={3} maxLength={4000} value={description} aria-describedby="class-description-hint"
            onChange={event => setDescription(event.target.value)} />
          <p id="class-description-hint" className="hint">Students see this when they open your invite link.</p>
        </div>
        <div className="field">
          <label htmlFor="class-timezone">Time zone</label>
          <select className="in" id="class-timezone" aria-describedby="class-timezone-hint" value={timezone} onChange={event => setTimezone(event.target.value)}>
            <option value="Asia/Karachi">Pakistan</option>
            <option value="Asia/Dubai">Dubai</option>
            <option value="Europe/London">London</option>
            <option value="America/New_York">New York</option>
            <option value="UTC">UTC</option>
          </select>
          <p id="class-timezone-hint" className="hint">Deadlines use this time zone.</p>
        </div>
        {error && <Notice tone="red" title="The course was not created" className="mb-5">{error}</Notice>}
        <div className="acts">
          <Button type="submit" variant="primary" size="lg" disabled={busy}>{busy ? "Creating…" : "Create course"}</Button>
          <Button to={vivaRoutes.teacher()} variant="quiet" size="lg">Cancel</Button>
        </div>
      </form>
    </Page>
  );
}
