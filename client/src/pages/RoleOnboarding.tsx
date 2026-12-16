import { useState } from "react";
import { Navigate, useLocation, useNavigate } from "react-router-dom";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { apiGet, apiPost, messageFor } from "@/api/platform.api";
import { safeReturnTo } from "@/lib/returnTo";
import { Bone, Button, Notice } from "@/components/viva/ui";
import AuthLayout from "@/layouts/AuthLayout";

type Role = "TEACHER" | "STUDENT";

const roles: { value: Role; name: string; description: string }[] = [
  { value: "STUDENT", name: "Student", description: "Join a course and take your interviews." },
  { value: "TEACHER", name: "Teacher", description: "Create courses and assignments, and see how each student did." },
];

export default function RoleOnboarding() {
  const [role, setRole] = useState<Role>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const location = useLocation();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const me = useQuery({ queryKey: ["me"], queryFn: () => apiGet<{ data: { onboardingRequired: boolean } }>("/user/me") });
  const destination = safeReturnTo((location.state as { from?: unknown } | null)?.from);

  const submit = async (event: React.SyntheticEvent) => {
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

  if (me.data && !me.data.data.onboardingRequired && !me.isError) return <Navigate to={destination} replace />;

  return (
    <AuthLayout>
      <h1 tabIndex={-1}>How will you use Viva?</h1>
      {me.isPending ? <div className="picks"><p role="status" className="sr">Loading</p><Bone className="h-[84px] w-full" /><Bone className="h-[84px] w-full" /></div> : me.isError ? (
        <Notice tone="red" title="Your account could not be loaded" actions={<Button size="sm" onClick={() => void me.refetch()}>Try again</Button>} />
      ) : (
        <form onSubmit={submit}>
          <fieldset disabled={busy} className="picks">
            <legend className="sr">I am a</legend>
            {roles.map(option => (
              <label key={option.value}>
                <input type="radio" name="account-role" value={option.value} checked={role === option.value} onChange={() => setRole(option.value)} />
                <span><b>{option.name}</b><span className="mut">{option.description}</span></span>
              </label>
            ))}
          </fieldset>
          {error && <Notice tone="red" title="Your choice was not saved" className="mt-5">{error}</Notice>}
          <Button type="submit" variant="primary" size="lg" disabled={!role || busy} className="mt-6 w-full">{busy ? "Saving…" : "Continue"}</Button>
        </form>
      )}
    </AuthLayout>
  );
}
