import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/http";
import { reportHash } from "@/lib/report/model";
import { FACILITY, makeCase, makeSummary, now, READER } from "@/test/fixtures";
import { CaseDetail } from "./CaseDetail";
import { CaseScreen } from "./CaseScreen";
import { CasesScreen } from "./CasesScreen";

const replace = vi.fn();
let search = new URLSearchParams();
vi.mock("next/navigation", () => ({
  useRouter: () => ({ replace }),
  usePathname: () => "/facility",
  useSearchParams: () => search,
}));

const api = vi.hoisted(() => ({
  listCases: vi.fn(),
  facilitySummary: vi.fn(),
  getCase: vi.fn(),
  reader: vi.fn(),
  getReport: vi.fn(),
  acknowledgeReport: vi.fn(),
}));
vi.mock("@/lib/api/endpoints", () => ({ api }));

function wrap(ui: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{ui}</QueryClientProvider>);
}

beforeEach(() => {
  vi.clearAllMocks();
  search = new URLSearchParams();
  api.facilitySummary.mockResolvedValue(makeSummary());
  api.listCases.mockResolvedValue({ cases: [makeCase()], next: null });
});

describe("CasesScreen", () => {
  it("shows the escrow figures and each case with who holds it", async () => {
    wrap(<CasesScreen account={FACILITY} />);
    expect(screen.getByRole("status", { name: "Loading cases" })).toBeInTheDocument();
    const row = (await screen.findByRole("link", { name: "#1042" })).closest("tr") as HTMLElement;
    expect(within(row).getByText("Chest and limb X-ray")).toBeInTheDocument();
    expect(within(row).getByText("Waiting for a reader")).toBeInTheDocument();
    expect(within(row).getByText("Router is matching")).toBeInTheDocument();
    expect(within(row).getByText("25.00")).toBeInTheDocument();
    expect(await screen.findByText("79.00")).toBeInTheDocument();
    expect(api.listCases).toHaveBeenCalledWith(
      { facility: FACILITY, status: undefined, limit: 20, before: undefined },
      expect.anything(),
    );
  });

  it("filters through the address bar and asks for the grouped statuses", async () => {
    wrap(<CasesScreen account={FACILITY} />);
    fireEvent.click(await screen.findByRole("button", { name: /Closed/ }));
    expect(replace).toHaveBeenCalledWith("/facility?show=closed", { scroll: false });

    search = new URLSearchParams("show=closed");
    wrap(<CasesScreen account={FACILITY} />);
    await waitFor(() =>
      expect(api.listCases).toHaveBeenLastCalledWith(
        expect.objectContaining({ status: ["Paid", "Refunded", "Split"] }),
        expect.anything(),
      ),
    );
  });

  it("counts cases on each filter and hides the dispute filter when there is none", async () => {
    wrap(<CasesScreen account={FACILITY} />);
    expect(await screen.findByRole("button", { name: "All 8" })).toHaveAttribute(
      "aria-pressed",
      "true",
    );
    expect(screen.getByRole("button", { name: "To review 1" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /In dispute/ })).toBeNull();
  });

  it("invites a new facility to open its first case", async () => {
    api.facilitySummary.mockResolvedValue(
      makeSummary({ Open: 0, Claimed: 0, Reported: 0, Paid: 0, Refunded: 0 }, "0"),
    );
    api.listCases.mockResolvedValue({ cases: [], next: null });
    wrap(<CasesScreen account={FACILITY} />);
    expect(await screen.findByText("No cases yet")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open your first case" })).toHaveAttribute(
      "href",
      "/facility/new",
    );
  });

  it("says when a filter is empty without suggesting a first case", async () => {
    search = new URLSearchParams("show=review");
    api.facilitySummary.mockResolvedValue(makeSummary({ Reported: 0 }));
    api.listCases.mockResolvedValue({ cases: [], next: null });
    wrap(<CasesScreen account={FACILITY} />);
    expect(await screen.findByText(/No cases in/)).toHaveTextContent(
      "No cases in to review right now.",
    );
    expect(screen.queryByText("No cases yet")).toBeNull();
  });

  it("offers a retry when the list fails", async () => {
    api.listCases.mockRejectedValueOnce(new ApiError(503, "unavailable", "down"));
    wrap(<CasesScreen account={FACILITY} />);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("link", { name: "#1042" })).toBeInTheDocument();
  });

  it("pages back through older cases", async () => {
    api.listCases
      .mockResolvedValueOnce({ cases: [makeCase()], next: "1042" })
      .mockResolvedValueOnce({ cases: [makeCase({ id: "1000" })], next: null });
    wrap(<CasesScreen account={FACILITY} />);
    fireEvent.click(await screen.findByRole("button", { name: "Show older cases" }));
    expect(await screen.findByRole("link", { name: "#1000" })).toBeInTheDocument();
    expect(api.listCases).toHaveBeenLastCalledWith(
      expect.objectContaining({ before: "1042" }),
      expect.anything(),
    );
    expect(screen.queryByRole("button", { name: "Show older cases" })).toBeNull();
  });
});

describe("CaseDetail", () => {
  const minutes = (n: number) => new Date(now.getTime() + n * 60_000);

  it("shows the live shortlist and the claim countdown for an open case", () => {
    render(
      <CaseDetail
        detail={{
          case: makeCase(),
          offers: [
            { reader: READER, until: minutes(10) },
            { reader: FACILITY, until: minutes(-1) },
          ],
        }}
        reader={null}
        now={now}
      />,
    );
    expect(screen.getByRole("heading", { name: "Waiting for a reader" })).toBeInTheDocument();
    expect(screen.getByText("3 h 00 m")).toBeInTheDocument();
    expect(screen.getByText("GCQ2…3JHL")).toBeInTheDocument();
    expect(screen.queryByText("GBRU…ZIRT")).toBeNull();
    expect(screen.getByText("offer ends in 10:00")).toBeInTheDocument();
  });

  it("explains the payout a facility is reviewing", () => {
    const c = makeCase({
      status: "Reported",
      readerAddress: READER,
      reportHash: "ab".repeat(32),
      deadline: minutes(60 * 47),
    });
    render(
      <CaseDetail
        detail={{ case: c, offers: [] }}
        reader={{ displayName: "Dr A. Mensah" } as never}
        now={now}
      />,
    );
    expect(screen.getByRole("heading", { name: "Your decision" })).toBeInTheDocument();
    expect(screen.getByText("1 d 23 h")).toBeInTheDocument();
    expect(screen.getByText("22.50 USDC")).toBeInTheDocument();
    expect(screen.getByText("2.50 USDC")).toBeInTheDocument();
    expect(screen.getByText("ab".repeat(32))).toBeInTheDocument();
    expect(screen.getByText(/Signed by Dr A. Mensah/)).toBeInTheDocument();
    expect(screen.getByText("Claimed by Dr A. Mensah")).toBeInTheDocument();
  });

  it("shows the recorded settlement once a case is closed", () => {
    const c = makeCase({
      status: "Paid",
      readerAddress: READER,
      reportHash: "cd".repeat(32),
      readerAmount: "225000000",
      facilityRefund: "0",
      fee: "25000000",
      settledAt: minutes(-5),
    });
    render(<CaseDetail detail={{ case: c, offers: [] }} reader={null} now={now} />);
    expect(screen.getByRole("heading", { name: "Settlement" })).toBeInTheDocument();
    expect(screen.getByText("0.00 USDC")).toBeInTheDocument();
    expect(screen.getByText("Paid to the reader")).toBeInTheDocument();
  });
});

describe("CaseScreen", () => {
  it("does not show another facility's case", async () => {
    api.getCase.mockResolvedValue({ case: makeCase({ facilityAddress: READER }), offers: [] });
    wrap(<CaseScreen id="1042" account={FACILITY} token="t" />);
    expect(
      await screen.findByRole("heading", { name: "Case #1042 is not one of yours" }),
    ).toBeInTheDocument();
  });

  it("treats a missing case the same way", async () => {
    api.getCase.mockRejectedValue(new ApiError(404, "not_found", "not found"));
    wrap(<CaseScreen id="9" account={FACILITY} token="t" />);
    expect(
      await screen.findByRole("heading", { name: "Case #9 is not one of yours" }),
    ).toBeInTheDocument();
  });

  it("loads the reader's name for a claimed case", async () => {
    api.getCase.mockResolvedValue({
      case: makeCase({ status: "Claimed", readerAddress: READER }),
      offers: [],
    });
    api.reader.mockResolvedValue({ reader: { displayName: "Dr L. Okafor" } });
    wrap(<CaseScreen id="1042" account={FACILITY} token="t" />);
    expect(
      await screen.findByRole("heading", { name: "Being read by Dr L. Okafor" }),
    ).toBeInTheDocument();
    expect(api.reader).toHaveBeenCalledWith(READER, expect.anything());
  });

  it("opens the signed report once its hash is onchain and checks it", async () => {
    const report = {
      version: 1 as const,
      caseId: "1042",
      modality: 1,
      reader: READER,
      technique: "",
      findings: [{ label: "Lungs", text: "Right pneumothorax." }],
      impression: "Right pneumothorax.",
      critical: true,
      signedAt: "2026-12-08T10:00:00.000Z",
    };
    const hash = await reportHash(report);
    api.getCase.mockResolvedValue({
      case: makeCase({ status: "Reported", readerAddress: READER, reportHash: hash }),
      offers: [],
    });
    api.reader.mockResolvedValue({ reader: { displayName: "Dr L. Okafor" } });
    api.getReport.mockResolvedValue({
      report,
      reportHash: hash,
      onchainHash: hash,
      verified: true,
    });
    wrap(<CaseScreen id="1042" account={FACILITY} token="t" />);
    expect(await screen.findByText(/Matches the fingerprint/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Critical finding");
    expect(api.getReport).toHaveBeenCalledWith("t", "1042", expect.anything());
    expect(await screen.findByText(/Signed by Dr L. Okafor on/)).toBeInTheDocument();

    api.acknowledgeReport.mockResolvedValue({
      acknowledgedAt: new Date("2026-12-08T03:00:00.000Z"),
      acknowledgedBy: FACILITY,
    });
    fireEvent.click(screen.getByRole("button", { name: "I have acted on this" }));
    expect(await screen.findByText(/Acknowledged .* by GBRU…ZIRT/)).toBeInTheDocument();
    expect(api.acknowledgeReport).toHaveBeenCalledWith("t", "1042");
    expect(screen.queryByRole("alert")).toBeNull();
  });

  it("keeps the alert up when the acknowledgement fails", async () => {
    const report = {
      version: 1 as const,
      caseId: "1042",
      modality: 1,
      reader: READER,
      technique: "",
      findings: [],
      impression: "Tension pneumothorax.",
      critical: true,
      signedAt: "2026-12-08T10:00:00.000Z",
    };
    const hash = await reportHash(report);
    api.getCase.mockResolvedValue({
      case: makeCase({ status: "Reported", readerAddress: READER, reportHash: hash }),
      offers: [],
    });
    api.reader.mockResolvedValue({ reader: { displayName: "Dr L. Okafor" } });
    api.getReport.mockResolvedValue({
      report,
      reportHash: hash,
      onchainHash: hash,
      verified: true,
      acknowledgedAt: null,
      acknowledgedBy: null,
    });
    api.acknowledgeReport.mockRejectedValue(
      new ApiError(0, "network", "Could not reach ScanBridge."),
    );
    wrap(<CaseScreen id="1042" account={FACILITY} token="t" />);
    fireEvent.click(await screen.findByRole("button", { name: "I have acted on this" }));
    expect(await screen.findByText(/The acknowledgement was not recorded/)).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("Critical finding");
  });

  it("does not ask for a report while the case is still being read", async () => {
    api.getCase.mockResolvedValue({
      case: makeCase({ status: "Claimed", readerAddress: READER }),
      offers: [],
    });
    api.reader.mockResolvedValue({ reader: { displayName: "Dr L. Okafor" } });
    wrap(<CaseScreen id="1042" account={FACILITY} token="t" />);
    await screen.findByRole("heading", { name: "Being read by Dr L. Okafor" });
    expect(api.getReport).not.toHaveBeenCalled();
  });
});
