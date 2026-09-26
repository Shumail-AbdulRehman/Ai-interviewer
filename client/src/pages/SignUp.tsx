import { useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { safeReturnTo } from "@/lib/returnTo";
import AuthLayout from "@/layouts/AuthLayout";
import Feedback from "@/components/product/Feedback";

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
  const submit = async (event: React.FormEvent) => {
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
  return <AuthLayout><main>{verify ? <><p className="ui-kicker mb-2">Check your inbox</p><h1 tabIndex={-1}>Verify your email</h1><p className="ui-meta mt-4">We sent a confirmation link to <strong className="break-all text-[var(--ui-ink)]">{email}</strong>. Open it to activate your account, then sign in.</p><Link className="ui-button mt-8" to={`/login?returnTo=${encodeURIComponent(returnTo)}`}>Go to sign in</Link></> : <><p className="ui-kicker mb-2">Create account</p><h1 tabIndex={-1}>{role === "TEACHER" ? "Create a teacher account" : "Create a student account"}</h1><p className="ui-meta mt-3">{role === "TEACHER" ? "Create classrooms and review assignment interviews." : "Join a class, submit work, and take assigned interviews."}</p><form onSubmit={submit} className="mt-9 space-y-5"><label>Email<input required autoComplete="email" type="email" className="ui-field" value={email} onChange={event => setEmail(event.target.value)} /></label><label>Password<input required minLength={6} autoComplete="new-password" type="password" className="ui-field" value={password} onChange={event => setPassword(event.target.value)} /><span className="ui-meta mt-1 block">At least 6 characters</span></label>{error && <Feedback error>{error}</Feedback>}<button disabled={busy} className="ui-button w-full">{busy ? "Creating account…" : "Create account"}</button></form><p className="ui-meta mt-8">Already have an account? <Link className="ui-link" to={`/login?returnTo=${encodeURIComponent(returnTo)}`}>Sign in</Link></p><p className="ui-meta mt-3">{role === "TEACHER" ? "Joining a class?" : "Teaching a class?"} <Link className="ui-link" to={`/signup?role=${role === "TEACHER" ? "student" : "teacher"}${suffix}`}>Choose {role === "TEACHER" ? "student" : "teacher"}</Link></p></>}</main></AuthLayout>;
}
