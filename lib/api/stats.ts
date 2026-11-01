import { z } from "zod";
import { request } from "./http";

export const networkStatsSchema = z.object({
  casesRead: z.number().int().nonnegative(),
  paidToReaders: z.string().regex(/^\d+$/),
  medianTurnaroundSeconds: z.number().nullable(),
  verifiedReaders: z.number().int().nonnegative(),
});

export type NetworkStats = z.infer<typeof networkStatsSchema>;

/** Stats for the public site, or null when the API is unreachable. */
export async function fetchNetworkStats(): Promise<NetworkStats | null> {
  try {
    return await request("/v1/stats", networkStatsSchema, { init: { next: { revalidate: 60 } } });
  } catch {
    return null;
  }
}
