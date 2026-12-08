// Case states and urgencies as the backend and contracts name them, with the
// words each audience sees. Keep the keys identical to scanbridge-backend.

export const URGENCIES = ["Routine", "Urgent", "Stat"] as const;
export type Urgency = (typeof URGENCIES)[number];

export const CASE_STATUSES = [
  "Open",
  "Claimed",
  "Reported",
  "Disputed",
  "Paid",
  "Refunded",
  "Split",
] as const;
export type CaseStatus = (typeof CASE_STATUSES)[number];

export const URGENCY_LABEL: Record<Urgency, string> = {
  Routine: "Routine",
  Urgent: "Urgent",
  Stat: "STAT",
};

/** How a facility reads each status. */
export const FACILITY_STATUS_LABEL: Record<CaseStatus, string> = {
  Open: "Waiting for a reader",
  Claimed: "Being read",
  Reported: "To review",
  Disputed: "In dispute",
  Paid: "Paid",
  Refunded: "Refunded",
  Split: "Settled by arbiter",
};

/** What the case's deadline means in each status, for the countdown label. */
export const DEADLINE_LABEL: Partial<Record<CaseStatus, string>> = {
  Open: "claim by",
  Claimed: "report due",
  Reported: "review window",
};

export const CLOSED_STATUSES: readonly CaseStatus[] = ["Paid", "Refunded", "Split"];

export const isClosed = (status: CaseStatus) => CLOSED_STATUSES.includes(status);

/** The network fee in basis points, as deployed (10%). */
export const DEFAULT_FEE_BPS = 1000;
