import type { ReactNode } from "react";
import { Brand } from "@/components/viva/ui";

/** The form on the left, a short moment from an interview on the blue half. */
export default function AuthLayout({ children }: { children: ReactNode }) {
  return (
    <div className="auth">
      <main className="auth-l"><Brand /><div className="box">{children}</div></main>
      <aside className="auth-r" aria-label="Example from an interview">
        <p><small>Examiner</small>You delete a key and leave its slot empty. What happens to the next search?</p>
        <p className="said"><small>Student</small>It stops there, even if the key I want is further along.</p>
        <p><small>Examiner</small>So what would you put in the slot instead?</p>
      </aside>
    </div>
  );
}
