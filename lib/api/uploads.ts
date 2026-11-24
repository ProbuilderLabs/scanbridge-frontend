// Resumable uploads over tus 1.0.0. A dropped connection resumes from the last
// chunk the API stored, so a phone on a weak line never starts a file again.
import { publicEnv } from "@/lib/env";
import { ApiError } from "./http";

const TUS = "1.0.0";
/** Small enough to finish on a slow line, well under the API's 8 MiB cap. */
export const CHUNK_BYTES = 2 * 1024 * 1024;
/** Waits between failed attempts at one chunk, in ms. */
export const RETRY_DELAYS = [1_000, 2_000, 4_000, 8_000, 15_000] as const;

export interface UploadOptions {
  token: string;
  file: Blob;
  /** An upload started earlier for this file, to resume. */
  uploadId?: string | null;
  /** Called once the upload exists, before any bytes go, so it can be kept. */
  onCreated?: (uploadId: string) => void;
  onProgress?: (sent: number, total: number) => void;
  signal?: AbortSignal;
  chunkBytes?: number;
  baseUrl?: string;
  /** For tests. */
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
}

const wait = (ms: number, signal?: AbortSignal) =>
  new Promise<void>((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(signal.reason);
      },
      { once: true },
    );
  });

async function tus(
  url: string,
  token: string,
  method: "POST" | "HEAD" | "PATCH" | "DELETE",
  headers: Record<string, string>,
  body?: Blob,
  signal?: AbortSignal,
): Promise<Response> {
  try {
    return await fetch(url, {
      method,
      body,
      signal,
      headers: { ...headers, authorization: `Bearer ${token}`, "tus-resumable": TUS },
    });
  } catch (error) {
    if (signal?.aborted) throw error;
    throw new ApiError(0, "network", "Could not reach ScanBridge. Check your connection.");
  }
}

async function failure(response: Response): Promise<ApiError> {
  const info = ((await response.json().catch(() => null)) ?? {}) as {
    error?: string;
    reason?: string;
  };
  return new ApiError(response.status, info.error ?? "http_error", info.reason ?? info.error);
}

const offsetOf = (response: Response) => {
  const value = Number(response.headers.get("upload-offset"));
  return Number.isSafeInteger(value) && value >= 0 ? value : null;
};

/** Worth trying again: no connection, a timeout, or the server having trouble. */
const transient = (error: unknown) =>
  error instanceof ApiError && (error.status === 0 || error.status === 408 || error.status >= 500);

/** Where an earlier upload stands, or null if the API no longer has it. */
export async function uploadOffset(
  token: string,
  uploadId: string,
  {
    baseUrl = publicEnv.NEXT_PUBLIC_API_URL,
    signal,
  }: { baseUrl?: string; signal?: AbortSignal } = {},
): Promise<number | null> {
  const response = await tus(
    `${baseUrl}/v1/uploads/${encodeURIComponent(uploadId)}`,
    token,
    "HEAD",
    {},
    undefined,
    signal,
  );
  if (response.status === 404 || response.status === 410) return null;
  if (!response.ok) throw await failure(response);
  const offset = offsetOf(response);
  if (offset === null) throw new ApiError(response.status, "bad_response", "Unexpected answer");
  return offset;
}

/** Cancels an upload. Missing ones are fine. */
export async function cancelUpload(
  token: string,
  uploadId: string,
  baseUrl = publicEnv.NEXT_PUBLIC_API_URL,
): Promise<void> {
  const response = await tus(
    `${baseUrl}/v1/uploads/${encodeURIComponent(uploadId)}`,
    token,
    "DELETE",
    {},
  );
  if (!response.ok && response.status !== 404) throw await failure(response);
}

/**
 * Sends one file and returns its upload id. Resumes `uploadId` when the API
 * still has it, else starts again. Each chunk is retried with backoff on
 * network or server trouble; after the last retry the error is thrown and the
 * caller can call again later with the same id.
 */
export async function uploadFile({
  token,
  file,
  uploadId,
  onCreated,
  onProgress,
  signal,
  chunkBytes = CHUNK_BYTES,
  baseUrl = publicEnv.NEXT_PUBLIC_API_URL,
  sleep = wait,
}: UploadOptions): Promise<string> {
  const total = file.size;

  async function attempt<T>(run: () => Promise<T>): Promise<T> {
    for (let tries = 0; ; tries++) {
      try {
        return await run();
      } catch (error) {
        const delay = RETRY_DELAYS[tries];
        if (!transient(error) || delay === undefined) throw error;
        await sleep(delay, signal);
      }
    }
  }

  let id = uploadId ?? null;
  let offset = id
    ? await attempt(() => uploadOffset(token, id as string, { baseUrl, signal }))
    : null;
  if (id === null || offset === null) {
    const created = await attempt(async () => {
      const response = await tus(
        `${baseUrl}/v1/uploads`,
        token,
        "POST",
        { "upload-length": String(total) },
        undefined,
        signal,
      );
      if (!response.ok) throw await failure(response);
      const location = response.headers.get("location") ?? "";
      const found = location.split("/").filter(Boolean).pop();
      if (!found) throw new ApiError(response.status, "bad_response", "Unexpected answer");
      return found;
    });
    id = created;
    offset = 0;
    onCreated?.(created);
  }
  onProgress?.(offset, total);

  const url = `${baseUrl}/v1/uploads/${encodeURIComponent(id)}`;
  while (offset < total) {
    const from: number = offset;
    offset = await attempt(async () => {
      const response = await tus(
        url,
        token,
        "PATCH",
        {
          "upload-offset": String(from),
          "content-type": "application/offset+octet-stream",
        },
        file.slice(from, Math.min(from + chunkBytes, total)),
        signal,
      );
      // The API has a different offset, e.g. a chunk landed before the line dropped.
      if (response.status === 409) {
        const server = offsetOf(response);
        if (server !== null) return server;
      }
      if (!response.ok) throw await failure(response);
      const next = offsetOf(response);
      if (next === null || next <= from) {
        throw new ApiError(response.status, "bad_response", "Unexpected answer");
      }
      return next;
    });
    onProgress?.(offset, total);
  }
  return id;
}
