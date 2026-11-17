import { z } from "zod";
import type { Draft } from "./model";

// Drafts live only on the reader's device, per reader and case, so closing
// the tab or losing the connection never loses a half written report. They
// hold clinical text, so they are dropped once signed or after two weeks.

const PREFIX = "scanbridge.draft.";
export const DRAFT_TTL_MS = 14 * 24 * 3600 * 1000;

const storedSchema = z.object({
  draft: z.object({
    technique: z.string(),
    findings: z.record(z.string(), z.string()),
    impression: z.string(),
    critical: z.boolean(),
  }),
  savedAt: z.number(),
});

const keyFor = (reader: string, caseId: string) => `${PREFIX}${reader}.${caseId}`;

export function saveDraft(
  reader: string,
  caseId: string,
  draft: Draft,
  now = Date.now(),
  storage: Storage = localStorage,
): boolean {
  try {
    storage.setItem(keyFor(reader, caseId), JSON.stringify({ draft, savedAt: now }));
    return true;
  } catch {
    // Storage full or blocked: the form still works, it just is not kept.
    return false;
  }
}

export function loadDraft(
  reader: string,
  caseId: string,
  storage: Storage = localStorage,
): { draft: Draft; savedAt: Date } | null {
  try {
    const raw = storage.getItem(keyFor(reader, caseId));
    const parsed = storedSchema.safeParse(raw ? JSON.parse(raw) : null);
    return parsed.success
      ? { draft: parsed.data.draft, savedAt: new Date(parsed.data.savedAt) }
      : null;
  } catch {
    return null;
  }
}

export function clearDraft(reader: string, caseId: string, storage: Storage = localStorage) {
  try {
    storage.removeItem(keyFor(reader, caseId));
  } catch {
    // Nothing to do if storage is blocked.
  }
}

/** Removes drafts older than the time to live, and any that cannot be read. */
export function pruneDrafts(now = Date.now(), storage: Storage = localStorage): number {
  const stale: string[] = [];
  try {
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (!key?.startsWith(PREFIX)) continue;
      let savedAt = 0;
      try {
        const parsed = storedSchema.safeParse(JSON.parse(storage.getItem(key) ?? "null"));
        if (parsed.success) savedAt = parsed.data.savedAt;
      } catch {
        // Unreadable: treat as stale.
      }
      if (now - savedAt > DRAFT_TTL_MS) stale.push(key);
    }
    for (const key of stale) storage.removeItem(key);
  } catch {
    return 0;
  }
  return stale.length;
}
