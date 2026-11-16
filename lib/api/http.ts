import type { z } from "zod";
import { publicEnv } from "@/lib/env";

/** The API answered with an error, or with something we could not read. */
export class ApiError extends Error {
  override name = "ApiError";
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message?: string) {
    super(message ?? code);
    this.status = status;
    this.code = code;
  }
}

export interface RequestOptions {
  method?: "GET" | "POST" | "PUT";
  body?: unknown;
  token?: string | null;
  signal?: AbortSignal;
  /** Passed to fetch, e.g. Next's `{ next: { revalidate: 60 } }`. */
  init?: RequestInit;
  baseUrl?: string;
}

/** Calls the backend and validates the answer against `schema`. */
export async function request<T>(
  path: string,
  schema: z.ZodType<T>,
  options: RequestOptions = {},
): Promise<T> {
  const response = await send(path, options);
  const data: unknown = await response.json().catch(() => null);
  const parsed = schema.safeParse(data);
  if (!parsed.success) throw new ApiError(response.status, "bad_response", "Unexpected answer");
  return parsed.data;
}

/** Calls the backend for a file and returns its bytes. */
export async function requestBytes(
  path: string,
  options: RequestOptions = {},
): Promise<Uint8Array> {
  const response = await send(path, options);
  return new Uint8Array(await response.arrayBuffer());
}

async function send(
  path: string,
  {
    method = "GET",
    body,
    token,
    signal,
    init,
    baseUrl = publicEnv.NEXT_PUBLIC_API_URL,
  }: RequestOptions,
): Promise<Response> {
  const headers = new Headers(init?.headers);
  if (token) headers.set("authorization", `Bearer ${token}`);
  let payload: BodyInit | undefined;
  if (body instanceof FormData) payload = body;
  else if (body !== undefined) {
    headers.set("content-type", "application/json");
    payload = JSON.stringify(body);
  }

  let response: Response;
  try {
    response = await fetch(`${baseUrl}${path}`, {
      ...init,
      method,
      headers,
      body: payload,
      signal,
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiError(0, "network", "Could not reach ScanBridge. Check your connection.");
  }

  if (!response.ok) {
    const data: unknown = await response.json().catch(() => null);
    const info = (data ?? {}) as { error?: string; reason?: string };
    throw new ApiError(response.status, info.error ?? "http_error", info.reason ?? info.error);
  }
  return response;
}
