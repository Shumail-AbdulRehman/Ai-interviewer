import { useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { safeReturnTo } from "@/lib/returnTo";
import AuthLayout from "@/layouts/AuthLayout";
import { Button, Notice } from "@/components/viva/ui";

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
  const signIn = async (event: React.SyntheticEvent) => {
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
  return (
    <AuthLayout>
      <form onSubmit={signIn}>
        <h1 tabIndex={-1}>Sign in</h1>
        <Button size="lg" disabled={busy} className="w-full" onClick={() => void google()}>Continue with Google</Button>
        <div className="or">or</div>
        <div className="field">
          <label htmlFor="email">Email</label>
          <input className="in" id="email" required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input className="in" id="password" required type="password" autoComplete="current-password" value={password} onChange={event => setPassword(event.target.value)} />
        </div>
        {error && <Notice tone="red" title="You’re not signed in" className="mb-5">{error}</Notice>}
        <Button type="submit" variant="primary" size="lg" disabled={busy} className="w-full">{busy ? "Signing in…" : "Sign in"}</Button>
        <p className="mut mt-6">
          New here? Sign up as a <Link className="link" to={`/signup?role=student${suffix}`}>student</Link> or a{" "}
          <Link className="link" to={`/signup?role=teacher${suffix}`}>teacher</Link>.
        </p>
      </form>
    </AuthLayout>
  );
}
