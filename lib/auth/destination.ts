import type { Me } from "@/lib/api/schemas";

/** Where to send someone after sign in: a safe `next` path, else their portal. */
export function destinationFor(me: Me | undefined, next: string | null): string | null {
  if (next?.startsWith("/") && !next.startsWith("//")) return next;
  if (me?.facility?.status === "Active") return "/facility";
  if (me?.reader?.status === "Active") return "/reader";
  return null;
}
