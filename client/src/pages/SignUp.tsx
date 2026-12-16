import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { safeReturnTo } from "@/lib/returnTo";
import AuthLayout from "@/layouts/AuthLayout";
import { Button, Notice } from "@/components/viva/ui";

export default function SignUp() {
  const [params] = useSearchParams();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [verify, setVerify] = useState(false);
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const role = params.get("role") === "teacher" ? "TEACHER" : "STUDENT";
  const returnTo = safeReturnTo(params.get("returnTo"));
  const suffix = returnTo === "/" ? "" : `&returnTo=${encodeURIComponent(returnTo)}`;
  const submit = async (event: React.SyntheticEvent) => {
    event.preventDefault(); setBusy(true); setError("");
    try {
      const result = await supabase.auth.signUp({ email: email.trim(), password, options: { data: { account_role: role }, emailRedirectTo: `${window.location.origin}/auth/callback` } });
      if (result.error) throw result.error;
      sessionStorage.setItem("auth-return-to", returnTo);
      if (result.data.session) { queryClient.clear(); navigate(returnTo, { replace: true }); }
      else setVerify(true);
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not create your account. Please try again."); }
    finally { setBusy(false); }
  };
  const isTeacher = role === "TEACHER";
  const signInPath = `/login?returnTo=${encodeURIComponent(returnTo)}`;
  return (
    <AuthLayout>
      {verify ? (
        <>
          <h1 tabIndex={-1}>Check your email</h1>
          <p className="lead">We sent a link to <b className="wrap-anywhere">{email}</b>. Open it to finish your account, then sign in.</p>
          <Button to={signInPath} variant="primary" size="lg" className="mt-7">Go to sign in</Button>
        </>
      ) : (
        <form onSubmit={submit}>
          <h1 tabIndex={-1}>{isTeacher ? "Create a teacher account" : "Create a student account"}</h1>
          <div className="field">
            <label htmlFor="signup-email">Email</label>
            <input className="in" id="signup-email" required type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="signup-password">Password</label>
            <input className="in" id="signup-password" required type="password" minLength={6} autoComplete="new-password"
              aria-describedby="signup-password-hint" value={password} onChange={event => setPassword(event.target.value)} />
            <p id="signup-password-hint" className="hint">At least 6 characters</p>
          </div>
          {error && <Notice tone="red" title="Your account was not created" className="mb-5">{error}</Notice>}
          <Button type="submit" variant="primary" size="lg" disabled={busy} className="w-full">{busy ? "Creating account…" : "Create account"}</Button>
          <p className="mut mt-6">Already have an account? <Link className="link" to={signInPath}>Sign in</Link></p>
          <p className="mut mt-1">
            {isTeacher ? "Taking interviews?" : "Teaching a course?"}{" "}
            <Link className="link" to={`/signup?role=${isTeacher ? "student" : "teacher"}${suffix}`}>Sign up as a {isTeacher ? "student" : "teacher"}</Link>
          </p>
        </form>
      )}
    </AuthLayout>
  );
}
