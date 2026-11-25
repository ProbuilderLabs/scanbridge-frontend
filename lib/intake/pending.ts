import { z } from "zod";
import { URGENCIES } from "@/lib/domain";

// A case that is not finished yet, kept on this device so a closed tab or a
// dropped connection continues where it stopped instead of uploading or
// paying twice. The record lives in localStorage; the cleaned files live in
// IndexedDB, which holds large blobs, and are deleted as soon as the API has
// the study. Only deidentified files are ever kept.

const PREFIX = "scanbridge.pending.";
const DB_NAME = "scanbridge";
const DB_STORE = "pending-files";

export interface CaseDraft {
  modality: number;
  urgency: (typeof URGENCIES)[number];
  /** The fee as typed, in USDC. */
  price: string;
  region: string;
  question: string;
}

const fileSchema = z.object({
  name: z.string(),
  type: z.string(),
  size: z.number().int().nonnegative(),
  uploadId: z.string().nullable(),
  done: z.boolean(),
});

const pendingSchema = z.object({
  version: z.literal(1),
  account: z.string(),
  savedAt: z.number(),
  modality: z.number().int().positive(),
  urgency: z.enum(URGENCIES),
  price: z.string(),
  region: z.string(),
  question: z.string(),
  files: z.array(fileSchema).min(1),
  studyId: z.string().nullable(),
  studyHash: z.string().nullable(),
  caseId: z.string().nullable(),
});

export type PendingFile = z.infer<typeof fileSchema>;
export type PendingCase = z.infer<typeof pendingSchema>;

/** Where the cleaned files wait. */
export interface FileVault {
  put(key: string, file: Blob): Promise<void>;
  get(key: string): Promise<Blob | null>;
  remove(keys: readonly string[]): Promise<void>;
}

export function memoryVault(): FileVault {
  const files = new Map<string, Blob>();
  return {
    async put(key, file) {
      files.set(key, file);
    },
    get: async (key) => files.get(key) ?? null,
    async remove(keys) {
      for (const key of keys) files.delete(key);
    },
  };
}

function idb<T>(mode: IDBTransactionMode, run: (store: IDBObjectStore) => IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    const opening = indexedDB.open(DB_NAME, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(DB_STORE);
    opening.onerror = () => reject(opening.error);
    opening.onsuccess = () => {
      const db = opening.result;
      const tx = db.transaction(DB_STORE, mode);
      const req = run(tx.objectStore(DB_STORE));
      tx.oncomplete = () => {
        db.close();
        resolve(req.result);
      };
      tx.onerror = tx.onabort = () => {
        db.close();
        reject(tx.error);
      };
    };
  });
}

/** IndexedDB in the browser; memory where it is missing, so nothing survives a reload there. */
export function browserVault(): FileVault {
  if (typeof indexedDB === "undefined") return memoryVault();
  return {
    async put(key, file) {
      await idb("readwrite", (s) => s.put(file, key));
    },
    async get(key) {
      const found = await idb<unknown>("readonly", (s) => s.get(key));
      return found instanceof Blob ? found : null;
    },
    async remove(keys) {
      if (keys.length === 0) return;
      await idb("readwrite", (s) => {
        let last: IDBRequest<undefined> = s.delete(keys[0] as string);
        for (const key of keys.slice(1)) last = s.delete(key);
        return last;
      });
    },
  };
}

const local = (): Storage | null => {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch {
    return null;
  }
};

export function createPendingStore({
  vault,
  storage = local,
}: {
  vault: FileVault;
  storage?: () => Storage | null;
}) {
  const recordKey = (account: string) => `${PREFIX}${account}`;
  const fileKey = (account: string, index: number) => `${account}:${index}`;
  const fileKeys = (p: PendingCase) => p.files.map((_, i) => fileKey(p.account, i));

  const store = {
    load(account: string): PendingCase | null {
      try {
        const raw = storage()?.getItem(recordKey(account));
        const parsed = pendingSchema.safeParse(raw ? JSON.parse(raw) : null);
        return parsed.success && parsed.data.account === account ? parsed.data : null;
      } catch {
        return null;
      }
    },

    save(pending: PendingCase): void {
      try {
        storage()?.setItem(
          recordKey(pending.account),
          JSON.stringify({ ...pending, savedAt: Date.now() }),
        );
      } catch {
        // Storage full or blocked: sending still works, it just cannot resume.
      }
    },

    /** Keeps the cleaned files first, then the record that points at them. */
    async begin(account: string, draft: CaseDraft, files: readonly File[]): Promise<PendingCase> {
      await Promise.all(files.map((f, i) => vault.put(fileKey(account, i), f)));
      const pending: PendingCase = {
        version: 1,
        account,
        savedAt: Date.now(),
        ...draft,
        files: files.map((f) => ({
          name: f.name,
          type: f.type,
          size: f.size,
          uploadId: null,
          done: false,
        })),
        studyId: null,
        studyHash: null,
        caseId: null,
      };
      store.save(pending);
      return pending;
    },

    async file(pending: PendingCase, index: number): Promise<File | null> {
      const meta = pending.files[index];
      const blob = meta ? await vault.get(fileKey(pending.account, index)) : null;
      return meta && blob ? new File([blob], meta.name, { type: meta.type }) : null;
    },

    /** Drops the kept files once the API has the study. */
    async dropFiles(pending: PendingCase): Promise<void> {
      await vault.remove(fileKeys(pending)).catch(() => undefined);
    },

    async clear(account: string): Promise<void> {
      const pending = store.load(account);
      try {
        storage()?.removeItem(recordKey(account));
      } catch {
        // Nothing to do if storage is blocked.
      }
      if (pending) await store.dropFiles(pending);
    },
  };
  return store;
}

export type PendingStore = ReturnType<typeof createPendingStore>;

let shared: PendingStore | null = null;
/** The device's store, made on first use so nothing touches storage on the server. */
export const pendingCases = (): PendingStore => {
  shared ??= createPendingStore({ vault: browserVault() });
  return shared;
};
