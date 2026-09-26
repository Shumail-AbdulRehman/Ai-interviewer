import { useQuery } from "@tanstack/react-query";
import { getInterviewHistory } from "@/api/user.api";

export function useInterviewHistory() {
  return useQuery({
    queryKey: ["interview-history"],
    queryFn: getInterviewHistory,
  });
}
