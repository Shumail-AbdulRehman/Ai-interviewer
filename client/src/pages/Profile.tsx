import { Link } from "react-router-dom";
import { useInterviewHistory } from "@/hooks/useInterviewHistory";

function Profile() {
  const { data: interviews = [], isLoading, error } = useInterviewHistory();

  return (
    <main className="min-h-screen bg-gray-50 px-4 py-10 text-gray-900">
      <div className="mx-auto max-w-4xl">
        <div className="mb-8 flex items-center justify-between gap-4">
          <div>
            <p className="text-sm font-medium text-gray-500">Candidate profile</p>
            <h1 className="text-3xl font-bold">Previous interviews</h1>
          </div>
          <Link className="rounded-md border bg-white px-4 py-2 text-sm underline" to="/">New interview</Link>
        </div>

        {isLoading && <p className="text-gray-600">Loading your interview history...</p>}
        {error && <p className="rounded-md bg-red-50 p-4 text-red-700">Could not load your interviews. Please sign in again.</p>}
        {!isLoading && !error && interviews.length === 0 && (
          <div className="rounded-xl border bg-white p-8 text-center text-gray-600">Your completed interview transcripts will appear here.</div>
        )}

        <div className="space-y-6">
          {interviews.map(interview => (
            <article className="rounded-xl border bg-white p-6 shadow-sm" key={interview.id}>
              <div className="mb-5 flex flex-wrap items-center justify-between gap-2 border-b pb-4">
                <div>
                  <h2 className="font-semibold">Technical interview</h2>
                  <p className="text-sm text-gray-500">{new Date(interview.createdAt).toLocaleString()}</p>
                </div>
                <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium">{interview.status}</span>
              </div>
              <div className="space-y-4">
                {interview.messages.map(message => (
                  <div key={message.id} className={message.role === "ASSISTANT" ? "rounded-lg bg-gray-100 p-4" : "rounded-lg bg-blue-50 p-4"}>
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-gray-500">
                      {message.role === "ASSISTANT" ? "Interviewer" : "You"}
                    </p>
                    <p dir="auto" className="whitespace-pre-wrap">{message.content}</p>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </div>
    </main>
  );
}

export default Profile;
