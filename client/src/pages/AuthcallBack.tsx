import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";
import { supabase } from "@/lib/supabase";
import { safeReturnTo } from "@/lib/returnTo";
import AuthLayout from "@/layouts/AuthLayout";
import { BrandMark, Button, Notice } from "@/components/viva/ui";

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
  return (
    <AuthLayout>
      {error ? (
        <>
          <h1 tabIndex={-1}>That did not work</h1>
          <Notice tone="red" title="You’re not signed in">{error}</Notice>
          <Button variant="primary" size="lg" className="mt-6" to={`/login?returnTo=${encodeURIComponent(destination)}`}>Back to sign in</Button>
        </>
      ) : <div className="text-center"><span className="joining" aria-hidden="true"><BrandMark /></span><h1 tabIndex={-1}>Signing you in</h1></div>}
    </AuthLayout>
  );
}
