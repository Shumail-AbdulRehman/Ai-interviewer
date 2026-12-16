import { useCallback, useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Navigate, Outlet, useLocation } from "react-router-dom";
import { AppSkeleton, Button, Notice } from "@/components/viva/ui";
import { supabase } from "@/lib/supabase";

type Session = "checking" | "failed" | "in" | "out";

export default function ProtectedRoute() {
  const location = useLocation();
  const queryClient = useQueryClient();
  const [session, setSession] = useState<Session>("checking");
  const check = useCallback(async () => {
    try {
      const { data, error } = await supabase.auth.getSession();
      return error ? "failed" : data.session ? "in" : "out";
    } catch {
      return "failed";
    }
  }, []);
  useEffect(() => {
    let active = true;
    void check().then(result => { if (active) setSession(result); });
    const { data } = supabase.auth.onAuthStateChange((event, next) => {
      if (!active) return;
      if (event === "SIGNED_OUT") queryClient.clear();
      setSession(next ? "in" : "out");
    });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [check, queryClient]);

  if (session === "in") return <Outlet />;
  if (session === "out") return <Navigate replace to="/login" state={{ from: location.pathname + location.search }} />;
  if (session === "checking") return <AppSkeleton fresh />;
  return (
    <main className="focus">
      <h1 tabIndex={-1}>We could not check that you’re signed in</h1>
      <Notice tone="red" title="Check your connection and try again."
        actions={<Button size="sm" onClick={() => { setSession("checking"); void check().then(setSession); }}>Try again</Button>} />
    </main>
  );
}
