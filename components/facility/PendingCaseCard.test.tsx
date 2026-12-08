import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { PendingCase } from "@/lib/intake/pending";
import { PendingCaseCard } from "./PendingCaseCard";

const api = vi.hoisted(() => ({ linkStudy: vi.fn() }));
vi.mock("@/lib/api/endpoints", () => ({ api }));
const cancelUpload = vi.hoisted(() => vi.fn(async () => undefined));
vi.mock("@/lib/api/uploads", () => ({ cancelUpload }));

const ACCOUNT = "GFAC";
const kept = (over: Partial<PendingCase> = {}): PendingCase => ({
  version: 1,
  account: ACCOUNT,
  savedAt: Date.now(),
  modality: 1,
  urgency: "Stat",
  price: "25",
  region: "",
  question: "",
  files: [
    { name: "a.jpg", type: "image/jpeg", size: 10, uploadId: "u1", done: true },
    { name: "b.jpg", type: "image/jpeg", size: 10, uploadId: null, done: false },
  ],
  studyId: null,
  studyHash: null,
  caseId: null,
  ...over,
});

const keep = (p: PendingCase) =>
  localStorage.setItem(`scanbridge.pending.${ACCOUNT}`, JSON.stringify(p));

function show() {
  const client = new QueryClient();
  render(
    <QueryClientProvider client={client}>
      <PendingCaseCard account={ACCOUNT} token="t" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
});

describe("PendingCaseCard", () => {
  it("shows nothing when no case is kept", () => {
    show();
    expect(screen.queryByText(/Unfinished/)).toBeNull();
  });

  it("offers to carry on or discard an unpaid case", async () => {
    keep(kept());
    show();
    expect(await screen.findByText("Unfinished on this device")).toBeInTheDocument();
    expect(screen.getByText(/2 files, started/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Continue" })).toHaveAttribute("href", "/facility/new");

    fireEvent.click(screen.getByRole("button", { name: "Discard" }));
    await waitFor(() => expect(screen.queryByText("Unfinished on this device")).toBeNull());
    expect(cancelUpload).toHaveBeenCalledWith("t", "u1");
    expect(localStorage.getItem(`scanbridge.pending.${ACCOUNT}`)).toBeNull();
  });

  it("attaches the study to a case already paid for", async () => {
    api.linkStudy.mockResolvedValue({ studyId: "s1", caseId: "214" });
    keep(kept({ studyId: "s1", studyHash: "a".repeat(64), caseId: "214" }));
    show();
    expect(await screen.findByText("The study is attached to case #214.")).toBeInTheDocument();
    expect(api.linkStudy).toHaveBeenCalledWith("t", "s1", "214");
    expect(localStorage.getItem(`scanbridge.pending.${ACCOUNT}`)).toBeNull();
  });

  it("lets the facility try the link again", async () => {
    api.linkStudy
      .mockRejectedValueOnce(new Error("Network down."))
      .mockResolvedValueOnce({ studyId: "s1", caseId: "214" });
    keep(kept({ studyId: "s1", studyHash: "a".repeat(64), caseId: "214" }));
    show();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("The study is attached to case #214.")).toBeInTheDocument();
    expect(api.linkStudy).toHaveBeenCalledTimes(2);
  });
});
