import { url } from "@/const/url";
import { getUserAccessToken } from "@/hooks/getUserAccessToken"
import axios from "axios"

export const me=async()=> {

    const access_token=await getUserAccessToken();

    const response = await axios.get(`${url}/user/me`, {
    headers: {
      Authorization: `Bearer ${access_token}`,
    },
  });

//   console.log("res::",response.data.data);

  return response.data.data;
}

export type InterviewHistoryMessage = {
  id: string;
  role: "USER" | "ASSISTANT";
  content: string;
  createdAt: string;
};

export type InterviewHistoryItem = {
  id: string;
  status: string;
  startedAt: string | null;
  completedAt: string | null;
  createdAt: string;
  messages: InterviewHistoryMessage[];
};

export async function getInterviewHistory(): Promise<InterviewHistoryItem[]> {
  const accessToken = await getUserAccessToken();
  const response = await axios.get<{ data: InterviewHistoryItem[] }>(`${url}/user/interviews`, {
    headers: { Authorization: `Bearer ${accessToken}` },
  });
  return response.data.data;
}
