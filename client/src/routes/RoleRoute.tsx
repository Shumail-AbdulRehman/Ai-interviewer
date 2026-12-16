import { Outlet } from "react-router-dom";
import { useAccount } from "@/api/account";
import { Button, Page } from "@/components/viva/ui";
import type { ShellRole } from "@/lib/shellModel";

export default function RoleRoute({ role }: { role: ShellRole }) {
  const { data } = useAccount();
  if (data?.accountRole === role) return <Outlet />;
  return (
    <Page>
      <div className="top" />
      <h1 tabIndex={-1}>This page is for {role === "TEACHER" ? "teachers" : "students"}</h1>
      {data && <p className="lead">You’re signed in as a {data.accountRole === "TEACHER" ? "teacher" : "student"}.</p>}
      <Button to="/" className="mt-6">Go home</Button>
    </Page>
  );
}
