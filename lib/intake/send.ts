// Sends a kept case's files one by one over resumable uploads, then asks the
// API to make the study from them. Every step is written back to the record,
// so calling this again after a failure or a reload carries on from there.
import { api } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/http";
import { uploadFile } from "@/lib/api/uploads";
import type { PendingCase, PendingStore } from "./pending";

export class FilesGoneError extends Error {
  override name = "FilesGoneError";
  constructor() {
    super("The cleaned files are no longer on this device. Discard this case and add them again.");
  }
}

export interface SendDeps {
  upload?: typeof uploadFile;
  createStudy?: typeof api.studyFromUploads;
}

export async function sendStudy(
  {
    token,
    pending,
    store,
    onProgress,
    signal,
  }: {
    token: string;
    pending: PendingCase;
    store: Pick<PendingStore, "save" | "file" | "dropFiles">;
    onProgress?: (sent: number, total: number) => void;
    signal?: AbortSignal;
  },
  { upload = uploadFile, createStudy = api.studyFromUploads }: SendDeps = {},
): Promise<{ studyId: string; studyHash: string }> {
  if (pending.studyId && pending.studyHash) {
    return { studyId: pending.studyId, studyHash: pending.studyHash };
  }
  const total = pending.files.reduce((n, f) => n + f.size, 0);

  async function sendAll() {
    for (const [index, meta] of pending.files.entries()) {
      if (meta.done) continue;
      const file = await store.file(pending, index);
      if (!file) throw new FilesGoneError();
      const before = pending.files.reduce((n, f) => n + (f.done ? f.size : 0), 0);
      meta.uploadId = await upload({
        token,
        file,
        uploadId: meta.uploadId,
        signal,
        onCreated: (id) => {
          meta.uploadId = id;
          store.save(pending);
        },
        onProgress: (sent) => onProgress?.(before + sent, total),
      });
      meta.done = true;
      store.save(pending);
    }
    onProgress?.(total, total);
  }

  const brief = { region: pending.region, question: pending.question };
  const ids = () => pending.files.map((f) => f.uploadId as string);
  await sendAll();
  let result: Awaited<ReturnType<typeof createStudy>>;
  try {
    result = await createStudy(token, pending.modality, ids(), brief);
  } catch (error) {
    // Uploads expire after a day. Check each one again and send what is gone.
    if (!(error instanceof ApiError && error.status === 422 && /upload \d+/.test(error.message))) {
      throw error;
    }
    for (const meta of pending.files) meta.done = false;
    await sendAll();
    result = await createStudy(token, pending.modality, ids(), brief);
  }

  pending.studyId = result.studyId;
  pending.studyHash = result.studyHash;
  store.save(pending);
  await store.dropFiles(pending);
  return { studyId: result.studyId, studyHash: result.studyHash };
}
