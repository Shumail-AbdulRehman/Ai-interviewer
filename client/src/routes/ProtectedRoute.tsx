import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useQueryClient } from "@tanstack/react-query";

export default function ProtectedRoute() {
  const location = useLocation();
  const queryClient = useQueryClient();
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [error, setError] = useState("");
  useEffect(() => {
    let active = true;
    supabase.auth.getSession().then(({ data, error: sessionError }) => { if (active) { setError(sessionError?.message || ""); setSignedIn(Boolean(data.session)); setReady(true); } }).catch(() => { if (active) { setError("Could not check your session."); setReady(true); } });
    const { data } = supabase.auth.onAuthStateChange((event, session) => { if (active) { if (event === "SIGNED_OUT") queryClient.clear(); setSignedIn(Boolean(session)); setReady(true); } });
    return () => { active = false; data.subscription.unsubscribe(); };
  }, [queryClient]);
  if (!ready) return <main className="app-centered-status" role="status"><div><div className="ui-skeleton mx-auto h-8 w-48" /><p>Checking your session…</p></div></main>;
  if (error) return <main className="app-centered-status"><div><h1 tabIndex={-1}>Session unavailable</h1><p>Check your connection and try again.</p><button type="button" className="ui-button" onClick={() => { setReady(false); setError(""); void supabase.auth.getSession().then(({ data, error: sessionError }) => { setError(sessionError?.message || ""); setSignedIn(Boolean(data.session)); setReady(true); }).catch(() => { setError("Could not check your session."); setReady(true); }); }}>Retry</button></div></main>;
  return signedIn ? <Outlet /> : <Navigate replace to="/login" state={{ from: location.pathname + location.search }} />;
}
