import { describe, expect, it } from "vitest";
import type { FacilitySummary } from "@/lib/api/schemas";
import { makeCase, now } from "@/test/fixtures";
import {
  CASE_FILTERS,
  caseHolder,
  filterByKey,
  filterCount,
  modalityLabel,
  nextDeadline,
  visibleFilters,
} from "./cases";

const reader = "GBRUACPGRKXJ53YHICZU46BLUOLSL6MKXBYRH2NWWZRKQGCVF72IZIRT";

const summary = (over: Partial<FacilitySummary["counts"]> = {}): FacilitySummary => ({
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
  held: "0",
});

describe("filters", () => {
  it("falls back to All for an unknown key", () => {
    expect(filterByKey("closed").statuses).toEqual(["Paid", "Refunded", "Split"]);
    expect(filterByKey("nope").key).toBe("all");
    expect(filterByKey(null).key).toBe("all");
  });

  it("counts cases per filter from the summary", () => {
    expect(filterCount(filterByKey("all"), summary())).toBe(8);
    expect(filterCount(filterByKey("closed"), summary())).toBe(4);
    expect(filterCount(filterByKey("open"), undefined)).toBeNull();
  });

  it("shows the dispute filter only when there is a dispute or it is selected", () => {
    const keys = (s: FacilitySummary | undefined, current = "all") =>
      visibleFilters(s, filterByKey(current)).map((f) => f.key);
    expect(keys(summary())).not.toContain("dispute");
    expect(keys(summary({ Disputed: 1 }))).toContain("dispute");
    expect(keys(summary(), "dispute")).toContain("dispute");
    expect(CASE_FILTERS).toHaveLength(6);
  });
});

describe("nextDeadline", () => {
  it("counts down to the deadline with what it means", () => {
    expect(nextDeadline(makeCase(), now)).toEqual({
      main: "3 h 00 m",
      note: "claim by",
      soon: false,
    });
    const claimed = makeCase({
      status: "Claimed",
      deadline: new Date(now.getTime() + 20 * 60_000),
    });
    expect(nextDeadline(claimed, now)).toEqual({ main: "20:00", note: "report due", soon: true });
  });

  it("says when a deadline has passed and what happens next", () => {
    const late = makeCase({ status: "Reported", deadline: new Date(now.getTime() - 1000) });
    expect(nextDeadline(late, now)).toMatchObject({
      main: "Passed",
      note: "payout on the next keeper pass",
    });
  });

  it("shows settled and disputed cases without a countdown", () => {
    const paid = makeCase({ status: "Paid", settledAt: new Date("2026-12-02T12:00:00Z") });
    expect(nextDeadline(paid, now)).toEqual({ main: "Done", note: "paid 2 Dec", soon: false });
    expect(nextDeadline(makeCase({ status: "Disputed" }), now).main).toBe("With arbiter");
    expect(nextDeadline(makeCase({ deadline: null }), now).main).toBe("None");
  });
});

describe("caseHolder and modalityLabel", () => {
  it("names who holds the case", () => {
    expect(caseHolder(makeCase())).toBe("Router is matching");
    expect(caseHolder(makeCase({ status: "Claimed", readerAddress: reader }))).toBe("GBRU…ZIRT");
    expect(caseHolder(makeCase({ status: "Claimed", readerAddress: reader }), "Dr A. Mensah")).toBe(
      "Dr A. Mensah",
    );
    expect(caseHolder(makeCase({ status: "Refunded" }))).toBe("Not claimed in time");
  });

  it("labels known and unknown modalities", () => {
    expect(modalityLabel(2)).toBe("12 lead ECG");
    expect(modalityLabel(3)).toBe("Unknown study");
  });
});
