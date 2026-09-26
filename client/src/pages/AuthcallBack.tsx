import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { safeReturnTo } from "@/lib/returnTo";
import AuthLayout from "@/layouts/AuthLayout";
import Feedback from "@/components/product/Feedback";

export default function AuthCallback() {
  const [error, setError] = useState("");
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  useEffect(() => {
    let active = true;
    const finish = async () => {
      const result = await supabase.auth.getSession();
      if (!active) return;
      if (result.error || !result.data.session) { setError(result.error?.message || "We could not complete sign in. Try again from the sign in page."); return; }
      const destination = safeReturnTo(sessionStorage.getItem("auth-return-to"));
      sessionStorage.removeItem("auth-return-to");
      queryClient.clear();
      navigate(destination, { replace: true });
    };
    void finish();
    return () => { active = false; };
  }, [navigate, queryClient]);
  const destination = safeReturnTo(sessionStorage.getItem("auth-return-to"));
  return <AuthLayout><main>
    <p className="ui-kicker mb-3">Account access</p>
    {error ? <><h1 tabIndex={-1}>Sign in needs another try</h1><div className="mt-6"><Feedback error>{error}</Feedback></div><Link className="ui-button mt-6" to={`/login?returnTo=${encodeURIComponent(destination)}`}>Back to sign in</Link></> : <><h1 tabIndex={-1}>Completing sign in</h1><p role="status" className="ui-meta mt-4">Checking your account and opening your workspace…</p></>}
  </main></AuthLayout>;
}
