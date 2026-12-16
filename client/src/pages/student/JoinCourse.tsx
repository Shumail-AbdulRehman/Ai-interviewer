import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { Button, Page, PageTop } from "@/components/viva/ui";
import { inviteCode } from "@/lib/inviteLink";
import { vivaRoutes } from "@/lib/vivaRoutes";

export default function JoinCourse() {
  const navigate = useNavigate();
  const [link, setLink] = useState("");
  const [wrong, setWrong] = useState(false);
  return (
    <Page>
      <PageTop back={{ label: "Home", to: vivaRoutes.student() }} />
      <div className="max-w-[560px]">
        <h1 tabIndex={-1}>Join a course</h1>
        <p className="lead">Your teacher sends you an invite link.</p>
        <form noValidate className="mt-[26px]" onSubmit={event => {
          event.preventDefault();
          const code = inviteCode(link);
          if (code) void navigate(`/join/${encodeURIComponent(code)}`);
          else setWrong(true);
        }}>
          <div className="field">
            <label htmlFor="invite-link">Invite link</label>
            <input className="in" id="invite-link" value={link} autoComplete="off" placeholder="Paste your invite link"
              aria-invalid={wrong || undefined} aria-describedby={wrong ? "invite-link-error" : undefined}
              onChange={event => { setLink(event.target.value); setWrong(false); }} />
            {wrong && <p id="invite-link-error" role="alert" className="err">That does not look like an invite link. Copy the whole link from your teacher.</p>}
          </div>
          <Button type="submit" variant="primary" size="lg">Find course</Button>
        </form>
      </div>
    </Page>
  );
}
