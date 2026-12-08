// How a facility sees its cases: filter groups, the next deadline and who
// holds the case. Pure functions, so the screens stay simple to test.
import type { Case, FacilitySummary } from "@/lib/api/schemas";
import { type CaseStatus, DEADLINE_LABEL } from "@/lib/domain";
import { formatDay, formatRemaining, shortAddress } from "@/lib/format";
import { MODALITIES } from "@/lib/modalities";

export interface CaseFilter {
  key: string;
  label: string;
  /** Undefined means every status. */
  statuses?: readonly CaseStatus[];
}

export const CASE_FILTERS: readonly CaseFilter[] = [
  { key: "all", label: "All" },
  { key: "open", label: "Waiting", statuses: ["Open"] },
  { key: "reading", label: "Being read", statuses: ["Claimed"] },
  { key: "review", label: "To review", statuses: ["Reported"] },
  { key: "dispute", label: "In dispute", statuses: ["Disputed"] },
  { key: "closed", label: "Closed", statuses: ["Paid", "Refunded", "Split"] },
];

export function filterByKey(key: string | null): CaseFilter {
  return CASE_FILTERS.find((f) => f.key === key) ?? (CASE_FILTERS[0] as CaseFilter);
}

/** How many cases a filter holds, or null when the summary is not loaded. */
export function filterCount(
  filter: CaseFilter,
  summary: FacilitySummary | undefined,
): number | null {
  if (!summary) return null;
  const statuses = filter.statuses ?? (Object.keys(summary.counts) as CaseStatus[]);
  return statuses.reduce((sum, s) => sum + summary.counts[s], 0);
}

/** Filters worth showing: the dispute tab only appears when there is a dispute. */
export function visibleFilters(summary: FacilitySummary | undefined, current: CaseFilter) {
  return CASE_FILTERS.filter(
    (f) => f.key !== "dispute" || f === current || (summary?.counts.Disputed ?? 0) > 0,
  );
}

export function modalityLabel(flag: number): string {
  return MODALITIES.find((m) => m.flag === flag)?.label ?? "Unknown study";
}

export interface Deadline {
  main: string;
  note: string;
  /** Less than an hour left on a live deadline. */
  soon: boolean;
}

const SETTLED_VERB: Partial<Record<CaseStatus, string>> = {
  Paid: "paid",
  Refunded: "refunded",
  Split: "settled",
};

const PASSED_NOTE: Partial<Record<CaseStatus, string>> = {
  Open: "refund on the next keeper pass",
  Claimed: "back to the queue shortly",
  Reported: "payout on the next keeper pass",
};

/** The countdown a facility sees for a case at `now`. */
export function nextDeadline(c: Case, now: Date): Deadline {
  const verb = SETTLED_VERB[c.status];
  if (verb) {
    return {
      main: "Done",
      note: c.settledAt ? `${verb} ${formatDay(c.settledAt)}` : verb,
      soon: false,
    };
  }
  if (c.status === "Disputed") return { main: "With arbiter", note: "dispute open", soon: false };
  const label = DEADLINE_LABEL[c.status];
  if (!c.deadline || !label) return { main: "None", note: "", soon: false };
  const left = c.deadline.getTime() - now.getTime();
  if (left <= 0) return { main: "Passed", note: PASSED_NOTE[c.status] ?? "", soon: true };
  return { main: formatRemaining(left), note: label, soon: left < 3_600_000 };
}

/** Who holds the case, in the facility's words. */
export function caseHolder(c: Case, readerName?: string | null): string {
  const reader = readerName ?? (c.readerAddress ? shortAddress(c.readerAddress) : null);
  switch (c.status) {
    case "Open":
      return "Router is matching";
    case "Refunded":
      return reader ? `Refunded after ${reader}` : "Not claimed in time";
    case "Split":
      return reader ? `Arbiter split with ${reader}` : "Arbiter split";
    default:
      return reader ?? "No reader";
  }
}
