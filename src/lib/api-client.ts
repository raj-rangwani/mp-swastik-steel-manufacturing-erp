import type { ApiResponse } from "@/types/api";

export async function fetchApi<T>(url: string, signal?: AbortSignal): Promise<T> {
  const response = await fetch(url, { signal, cache: "no-store" });
  let body: ApiResponse<T>;
  try {
    body = (await response.json()) as ApiResponse<T>;
  } catch {
    throw new Error(`The server returned an unreadable response (${response.status}).`);
  }
  if (!body.success) throw new Error(body.error.message);
  return body.data;
}
