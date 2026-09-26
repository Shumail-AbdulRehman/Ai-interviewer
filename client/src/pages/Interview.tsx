import { useInterviewVoice } from "@/hooks/useInterviewVoice";
import { Button } from "@chakra-ui/react";
import { useEffect } from "react";
import { getInterviewDraft } from "@/lib/interviewDraft";
import { Link, Navigate, useParams } from "react-router-dom";

function Interview() {
  const { interviewId } = useParams();

  const {
    state,
    userTranscript,
    assistantText,
    error,
    connect,
    disconnect,
  } = useInterviewVoice();

  const draft = getInterviewDraft(interviewId);

  const isStarted =
    state !== "DISCONNECTED";

  const startInterview = async () => {
    console.log(
      "Starting interview:",
      interviewId
    );

    if (draft) await connect(draft.id, draft.cvText);
  };

  const endInterview = async () => {
    await disconnect();
  };

  /*
   * If user leaves the page,
   * stop microphone + WebSocket.
   */
  useEffect(() => {
    return () => {
      void disconnect();
    };
  }, [disconnect]);

  if (!draft) return <Navigate to="/" replace />;

  return (
    <div className="chakra-theme light text-gray-900 min-h-screen bg-gray-50 flex items-center justify-center p-6">

      <div className="w-full max-w-2xl bg-white rounded-xl shadow-sm border p-8">

        {/* -------------------------
            HEADER
        ------------------------- */}

        <div className="text-center mb-8">
          <h1 className="text-2xl font-bold">
            Technical Interview
          </h1>

          <p className="text-gray-500 mt-2">
            A conversation about the technical skills and projects in your CV.
          </p>
        </div>


        <p className="text-sm text-gray-600 mb-6 text-center">
          You’ll hear an AI-generated voice. Answer naturally in Urdu and English after each question. Your complete transcript is saved to your account when the interview ends.
        </p>

        {/* -------------------------
            STATE
        ------------------------- */}

        <div className="mb-6 text-center" role="status" aria-live="polite">
          <p className="text-sm text-gray-500">
            Interview Status
          </p>

          <p className="font-semibold mt-1">
            {getStateMessage(state)}
          </p>
        </div>


        {/* -------------------------
            AI QUESTION
        ------------------------- */}

        {assistantText && (
          <div className="mb-6">
            <p className="text-sm font-semibold text-gray-500 mb-2">
              Interviewer
            </p>

            <div className="bg-gray-100 rounded-lg p-4">
              <p dir="auto">
                {assistantText}
              </p>
            </div>
          </div>
        )}


        {/* -------------------------
            USER TRANSCRIPT
        ------------------------- */}

        {userTranscript && (
          <div className="mb-6">
            <p className="text-sm font-semibold text-gray-500 mb-2">
              You
            </p>

            <div className="bg-blue-50 rounded-lg p-4">
              <p dir="auto">
                {userTranscript}
              </p>
            </div>
          </div>
        )}


        {/* -------------------------
            ERROR
        ------------------------- */}

        {error && (
          <div role="alert" className="mb-6 bg-red-50 border border-red-200 rounded-lg p-4">
            <p className="text-red-600">
              {error}
            </p>
          </div>
        )}


        {/* -------------------------
            BUTTONS
        ------------------------- */}

        <div className="flex justify-center gap-4">

          {!isStarted && <Link className="underline self-center" to="/">Change CV</Link>}
          {!isStarted ? (
            <Button
              onClick={startInterview}
            >
              Start Interview
            </Button>
          ) : (
            <Button
              onClick={endInterview}
            >
              End Interview
            </Button>
          )}

        </div>

      </div>

    </div>
  );
}


/*
 * Convert internal state into
 * something understandable
 * for the candidate.
 */
function getStateMessage(
  state: string
) {
  switch (state) {

    case "DISCONNECTED":
      return "Ready to start";

    case "CONNECTING":
      return "Connecting...";

    case "LISTENING":
      return "Your turn — speak now";

    case "USER_SPEAKING":
      return "Listening to your answer...";

    case "THINKING":
      return "Interviewer is thinking...";

    case "AI_SPEAKING":
      return "Interviewer is speaking...";

    default:
      return state;
  }
}

export default Interview;
