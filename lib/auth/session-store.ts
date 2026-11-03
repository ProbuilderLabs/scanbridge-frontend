import { z } from "zod";
import type { Session } from "@/lib/api/schemas";

const KEY = "scanbridge.session";

const stored = z.object({
  token: z.string().min(1),
  account: z.string().min(1),
  expiresAt: z.iso.datetime().transform((s) => new Date(s)),
});

/** The saved session, or null when there is none, it is unreadable or it expired. */
export function loadSession(storage: Storage = localStorage, now = new Date()): Session | null {
  const raw = storage.getItem(KEY);
  if (!raw) return null;
  try {
    const session = stored.parse(JSON.parse(raw));
    if (session.expiresAt <= now) {
      storage.removeItem(KEY);
      return null;
    }
    return session;
  } catch {
    storage.removeItem(KEY);
    return null;
  }
}

export function saveSession(session: Session, storage: Storage = localStorage) {
  storage.setItem(KEY, JSON.stringify({ ...session, expiresAt: session.expiresAt.toISOString() }));
}

export function clearSession(storage: Storage = localStorage) {
  storage.removeItem(KEY);
}
