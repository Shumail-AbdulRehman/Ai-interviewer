import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, messageFor } from "@/api/platform.api";
import { safeReturnTo } from "@/lib/returnTo";
import Feedback from "@/components/product/Feedback";

type Role = "TEACHER" | "STUDENT";

export default function RoleOnboarding() {
  const [role, setRole] = useState<Role>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: () => apiGet<{ data: { onboardingRequired: boolean } }>("/user/me") });
  const destination = safeReturnTo((location.state as { from?: unknown } | null)?.from);

  const submit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!role) return;
    setBusy(true);
    setError("");
    try {
      await apiPost("/user/onboard-role", { role });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
      navigate(destination, { replace: true });
    } catch (cause) {
      setError(messageFor(cause));
    } finally {
      setBusy(false);
    }
  };

  if (me.isPending) return <main className="app-centered-status" role="status">Loading your account…</main>;
  if (me.isError) return <main className="app-centered-status"><div><h1 tabIndex={-1}>Could not load your account</h1><p>Check your connection and try again.</p><button type="button" className="ui-button" onClick={() => void me.refetch()}>Retry</button></div></main>;
  if (!me.data.data.onboardingRequired) return <Navigate to={destination} replace />;

  return <main className="min-h-dvh bg-[var(--ui-canvas)] px-4 py-10 text-[var(--ui-ink)] sm:px-8 sm:py-16">
    <div className="mx-auto max-w-[560px]">
      <p className="app-wordmark">AI Interviewer</p>
      <div className="mt-12 border-t border-[var(--ui-rule)] pt-8 sm:mt-16">
        <p className="ui-kicker">Account setup</p>
        <h1 tabIndex={-1} className="ui-page-title mt-3">Choose your workspace</h1>
        <p className="mt-4 max-w-[54ch] text-[var(--ui-secondary)]">Your role determines which classroom tools you can use. Choose the role you use for this account.</p>
        <form onSubmit={submit} className="mt-9">
          <fieldset disabled={busy}>
            <legend className="mb-3 text-sm font-semibold">I use AI Interviewer as a</legend>
            <div className="divide-y divide-[var(--ui-rule)] border-y border-[var(--ui-rule)]">
              {([
                { value: "STUDENT" as const, name: "Student", description: "Join a class, submit coursework, and take assigned interviews." },
                { value: "TEACHER" as const, name: "Teacher", description: "Create classes and assignments, then review interview evidence." },
              ]).map(option => <label key={option.value} className={`flex min-h-[84px] cursor-pointer items-start gap-4 px-3 py-5 ${role === option.value ? "bg-[var(--ui-accent-soft)]" : "hover:bg-[var(--ui-subtle)]"}`}>
                <input type="radio" name="account-role" value={option.value} checked={role === option.value} onChange={() => setRole(option.value)} className="mt-1 h-5 w-5 accent-[var(--ui-accent)]" />
                <span><strong className="block text-base font-semibold">{option.name}</strong><span className="ui-meta mt-1 block">{option.description}</span></span>
              </label>)}
            </div>
          </fieldset>
          {error && <div className="mt-5"><Feedback error>{error}</Feedback></div>}
          <button type="submit" disabled={!role || busy} className="ui-button mt-7 min-w-36">{busy ? "Saving…" : "Continue"}</button>
        </form>
      </div>
    </div>
  </main>;
}
