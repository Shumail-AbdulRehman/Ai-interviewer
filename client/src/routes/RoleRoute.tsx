import { Link, Outlet } from "react-router-dom";
import { useQueryClient } from "@tanstack/react-query";

type Role = "TEACHER" | "STUDENT";
type Me = { data: { accountRole: Role } };
export default function RoleRoute({ role }: { role: Role }) {
  const queryClient = useQueryClient();
  const accountRole = queryClient.getQueryData<Me>(["me"])?.data.accountRole;
  if (accountRole === role) return <Outlet />;
  return <main className="ui-page ui-page-narrow"><p className="ui-kicker">Access limited</p><h1 tabIndex={-1} className="ui-page-title mt-3">This page is for {role === "TEACHER" ? "teachers" : "students"}</h1><p className="ui-meta mt-4">{accountRole ? `Your account is set up as a ${accountRole === "TEACHER" ? "teacher" : "student"}.` : "Your account does not have access to this page."}</p><Link to="/" className="ui-button mt-7">Return to workspace</Link></main>;
}
