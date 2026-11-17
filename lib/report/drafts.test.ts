import { beforeEach, describe, expect, it } from "vitest";
import { clearDraft, DRAFT_TTL_MS, loadDraft, pruneDrafts, saveDraft } from "./drafts";
import { emptyDraft } from "./model";

const A = "GREADERA";
const B = "GREADERB";

describe("drafts", () => {
  beforeEach(() => localStorage.clear());

  it("keeps a draft per reader and case", () => {
    const draft = { ...emptyDraft(1), impression: "Normal chest." };
    expect(saveDraft(A, "1050", draft, 1_000)).toBe(true);
    expect(loadDraft(A, "1050")).toEqual({ draft, savedAt: new Date(1_000) });
    expect(loadDraft(B, "1050")).toBeNull();
    expect(loadDraft(A, "1051")).toBeNull();
    clearDraft(A, "1050");
    expect(loadDraft(A, "1050")).toBeNull();
  });

  it("ignores a draft it cannot read", () => {
    localStorage.setItem(`scanbridge.draft.${A}.1050`, "{not json");
    expect(loadDraft(A, "1050")).toBeNull();
    localStorage.setItem(`scanbridge.draft.${A}.1050`, JSON.stringify({ draft: {}, savedAt: 1 }));
    expect(loadDraft(A, "1050")).toBeNull();
  });

  it("drops drafts past their time and broken ones, and nothing else", () => {
    const now = 100 * DRAFT_TTL_MS;
    saveDraft(A, "1", emptyDraft(1), now - DRAFT_TTL_MS - 1);
    saveDraft(A, "2", emptyDraft(1), now - 1_000);
    localStorage.setItem("scanbridge.draft.broken", "?");
    localStorage.setItem("scanbridge.session", "keep");
    expect(pruneDrafts(now)).toBe(2);
    expect(loadDraft(A, "2")).not.toBeNull();
    expect(localStorage.getItem("scanbridge.session")).toBe("keep");
  });

  it("reports when storage refuses the draft", () => {
    const full = {
      setItem: () => {
        throw new DOMException("full", "QuotaExceededError");
      },
    } as unknown as Storage;
    expect(saveDraft(A, "1", emptyDraft(1), 0, full)).toBe(false);
  });
});
