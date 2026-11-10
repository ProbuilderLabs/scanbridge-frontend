import type { Urgency } from "@/lib/domain";

const HOUR = 3600;

/** What each urgency asks of a reader, and the price a facility starts from. */
export const TIERS: Record<
  Urgency,
  { claimWindow: number; reportWindow: number; suggestedPrice: string }
> = {
  Routine: { claimWindow: 24 * HOUR, reportWindow: 24 * HOUR, suggestedPrice: "12" },
  Urgent: { claimWindow: 4 * HOUR, reportWindow: 4 * HOUR, suggestedPrice: "18" },
  Stat: { claimWindow: HOUR, reportWindow: HOUR, suggestedPrice: "25" },
};

/** The contract's minimum price as deployed: 1 USDC. */
export const MIN_PRICE = 10_000_000n;
