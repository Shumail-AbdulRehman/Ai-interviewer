import { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { safeReturnTo } from "@/lib/returnTo";
import AuthLayout from "@/layouts/AuthLayout";
import Feedback from "@/components/product/Feedback";

export default function SignIn() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [params] = useSearchParams();
  const navigate = useNavigate();
  const location = useLocation();
  const queryClient = useQueryClient();
  const returnTo = safeReturnTo((location.state as { from?: unknown } | null)?.from || params.get("returnTo"));
  const suffix = returnTo === "/" ? "" : `&returnTo=${encodeURIComponent(returnTo)}`;
  const signIn = async (event: React.FormEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await supabase.auth.signInWithPassword({ email: email.trim(), password });
      if (result.error) throw result.error;
      queryClient.clear();
      navigate(returnTo, { replace: true });
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not sign in. Please try again."); }
    finally { setBusy(false); }
  };
  const google = async () => {
    setBusy(true); setError("");
    sessionStorage.setItem("auth-return-to", returnTo);
    const result = await supabase.auth.signInWithOAuth({ provider: "google", options: { redirectTo: `${window.location.origin}/auth/callback` } });
    if (result.error) { setError(result.error.message); setBusy(false); }
  };
  return <AuthLayout><main><p className="ui-kicker mb-2">Welcome back</p><h1 tabIndex={-1}>Sign in</h1><p className="ui-meta mt-3">Continue to your classroom workspace.</p>
    <form onSubmit={signIn} className="mt-9 space-y-5"><label>Email<input required autoComplete="email" type="email" className="ui-field" value={email} onChange={event => setEmail(event.target.value)} /></label><label>Password<input required autoComplete="current-password" type="password" className="ui-field" value={password} onChange={event => setPassword(event.target.value)} /></label>{error && <Feedback error>{error}</Feedback>}<button disabled={busy} className="ui-button w-full">{busy ? "Signing in…" : "Sign in"}</button></form>
    <div className="my-7 flex items-center gap-3 text-sm text-[var(--ui-muted)]"><span className="h-px flex-1 bg-[var(--ui-rule)]" />or<span className="h-px flex-1 bg-[var(--ui-rule)]" /></div><button type="button" disabled={busy} className="ui-button-secondary w-full" onClick={() => void google()}>Continue with Google</button><p className="ui-meta mt-8">New here? <Link className="ui-link" to={`/signup?role=student${suffix}`}>Student sign up</Link> · <Link className="ui-link" to={`/signup?role=teacher${suffix}`}>Teacher sign up</Link></p>
  </main></AuthLayout>;
}
