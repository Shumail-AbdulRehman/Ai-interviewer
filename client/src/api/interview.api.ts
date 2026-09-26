import { url } from "@/const/url";
import axios from "axios";
import { getUserAccessToken } from "@/hooks/getUserAccessToken";

export async function preInterview(data: FormData): Promise<{ cvText: string; interviewId: string }> {
  try {
    const accessToken = await getUserAccessToken();
    const response = await axios.post<{ cvText: string; interviewId: string }>(`${url}/interview/cv`, data, {
      headers: { Authorization: `Bearer ${accessToken}` },
    });
    return response.data;
  } catch (error) {
    if (axios.isAxiosError(error)) {
      throw new Error(error.response?.data?.error || "Could not upload your CV. Check that the backend is running.");
    }
    throw error;
  }
}
