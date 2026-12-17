import axios from "axios";
import { url } from "@/const/url";
import { getUserAccessToken } from "@/hooks/getUserAccessToken";

async function headers() {
  const token = await getUserAccessToken();
  if (!token) throw new Error("Please sign in again.");
  return { Authorization: `Bearer ${token}` };
}

export async function apiGet<T>(path: string): Promise<T> {
  const response = await axios.get<T>(`${url}${path}`, { headers: await headers() });
  return response.data;
}

export async function apiGetFile(path: string): Promise<Blob> {
  const response = await axios.get<Blob>(`${url}${path}`, { headers: await headers(), responseType: "blob" });
  return response.data;
}

export async function apiPost<T>(path: string, body?: unknown): Promise<T> {
  const response = await axios.post<T>(`${url}${path}`, body, { headers: await headers() });
  return response.data;
}

export async function apiDelete<T>(path: string, body?: unknown): Promise<T> {
  const response = await axios.delete<T>(`${url}${path}`, { headers: await headers(), data: body });
  return response.data;
}

export async function apiUpload<T>(path: string, body: FormData, options?: { signal?: AbortSignal; onProgress?: (percent: number) => void }): Promise<T> {
  const response = await axios.post<T>(`${url}${path}`, body, { headers: await headers(), signal: options?.signal, onUploadProgress: event => { if (event.total) options?.onProgress?.(Math.round(event.loaded / event.total * 100)); } });
  return response.data;
}

export function messageFor(error: unknown) {
  return axios.isAxiosError(error) ? error.response?.data?.error || "Something went wrong." : error instanceof Error ? error.message : "Something went wrong.";
}
