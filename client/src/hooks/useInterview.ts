import { preInterview } from "@/api/interview.api";
import { createInterviewDraft } from "@/lib/interviewDraft";
import { useMutation } from "@tanstack/react-query";
import { useNavigate } from "react-router-dom";

export const usePreInterview = () => {
  const navigate = useNavigate();
  return useMutation({
    mutationFn: preInterview,
    gcTime: 0,
    onSuccess: ({ cvText, interviewId }) => {
      navigate(`/interview/${createInterviewDraft(interviewId, cvText)}`);
    },
  });
};
