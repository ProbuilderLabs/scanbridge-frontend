// Sample records shared by tests.
import type { Case, FacilitySummary } from "@/lib/api/schemas";

export const now = new Date("2026-12-08T12:00:00Z");

export const FACILITY = "GBRUACPGRKXJ53YHICZU46BLUOLSL6MKXBYRH2NWWZRKQGCVF72IZIRT";
export const READER = "GCQ2MZPOEXLHQ7RNPYSX4B4MVFWAGTSMMVXXSF3SUAEK7WJ6DGVJ3JHL";

export function makeCase(over: Partial<Case> = {}): Case {
  return {
    id: "1042",
    facilityAddress: FACILITY,
    readerAddress: null,
    modality: 1,
    jurisdiction: "NG",
    urgency: "Routine",
    price: "250000000",
    status: "Open",
    deadline: new Date(now.getTime() + 3 * 3_600_000),
    reportHash: null,
    readerAmount: null,
    facilityRefund: null,
    fee: null,
    openedAt: new Date(now.getTime() - 3_600_000),
    settledAt: null,
    ...over,
  };
}

export function makeSummary(
  over: Partial<FacilitySummary["counts"]> = {},
  held = "790000000",
): FacilitySummary {
  return {
    counts: {
      Open: 2,
      Claimed: 1,
      Reported: 1,
      Disputed: 0,
      Paid: 3,
      Refunded: 1,
      Split: 0,
      ...over,
    },
    held,
  };
}
