import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/http";
import type { Earnings, Payout, Reader } from "@/lib/api/schemas";
import { READER } from "@/test/fixtures";
import { EarningsScreen } from "./EarningsScreen";

const api = vi.hoisted(() => ({ readerEarnings: vi.fn() }));
vi.mock("@/lib/api/endpoints", () => ({ api }));

const NOW = new Date("2026-12-08T12:00:00Z");
const TX = "200258b27ff143cd55ac1f3c22082b26db2a2f8f84d13976d81b54a34e418967";
const reader = {
  completed: 38,
  claimExpired: 1,
  disputesWon: 2,
  disputesLost: 0,
} as unknown as Reader;

const payout = (caseId: string, over: Partial<Payout> = {}): Payout => ({
  caseId,
  modality: 1,
  urgency: "Routine",
  status: "Paid",
  price: "250000000",
  readerAmount: "225000000",
  settledAt: new Date("2026-12-06T09:00:00Z"),
  settledTx: TX,
  ...over,
});

const earnings = (payouts: Payout[], over: Partial<Earnings> = {}): Earnings => ({
  paid: { total: "972000000", cases: 6 },
  months: [
    { month: "2026-11", total: "250000000", cases: 2 },
    { month: "2026-12", total: "722000000", cases: 4 },
  ],
  inProgress: {
    Claimed: { count: 1, gross: "100000000" },
    Reported: { count: 1, gross: "250000000" },
    Disputed: { count: 0, gross: "0" },
  },
  payouts,
  ...over,
});

function setup(balance: (() => Promise<bigint | null>) | null = async () => 4_122_000_000n) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <EarningsScreen account={READER} reader={reader} balance={balance} now={NOW} />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("EarningsScreen", () => {
  it("shows the balance, this month, what is in review and each payout", async () => {
    api.readerEarnings.mockResolvedValue(
      earnings([payout("1039"), payout("1027", { status: "Split", readerAmount: "36900000" })]),
    );
    setup();
    expect(await screen.findByText(/412\.20/)).toHaveTextContent("412.20USDC");
    expect(screen.getByText("Paid in December").nextSibling).toHaveTextContent("72.20");
    // 25 USDC in review, less the 10% network fee.
    expect(screen.getByText("In review, not yet paid").nextSibling).toHaveTextContent("22.50");
    expect(screen.getByText("97.20")).toBeInTheDocument();

    const rows = screen.getAllByRole("row").slice(1);
    expect(rows).toHaveLength(2);
    expect(within(rows[0] as HTMLElement).getByText("#1039")).toBeInTheDocument();
    expect(within(rows[0] as HTMLElement).getByText("Paid in full")).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText("Split by the arbiter")).toBeInTheDocument();
    expect(within(rows[1] as HTMLElement).getByText("3.69")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Payout transaction for case 1039" })).toHaveAttribute(
      "href",
      `https://stellar.expert/explorer/testnet/tx/${TX}`,
    );
    expect(api.readerEarnings).toHaveBeenCalledWith(
      READER,
      { before: undefined, limit: 20 },
      expect.anything(),
    );
  });

  it("keeps the track record and the coming cash out", async () => {
    api.readerEarnings.mockResolvedValue(earnings([]));
    setup();
    expect(screen.getByText("Completed").nextSibling).toHaveTextContent("38");
    expect(screen.getByText("Claims lapsed").nextSibling).toHaveTextContent("1");
    expect(screen.getByRole("button", { name: "Withdraw" })).toBeDisabled();
  });

  it("explains an empty history", async () => {
    api.readerEarnings.mockResolvedValue(
      earnings([], { paid: { total: "0", cases: 0 }, months: [] }),
    );
    setup();
    expect(await screen.findByText("No payouts yet")).toBeInTheDocument();
    expect(screen.getByText("Paid in December").nextSibling).toHaveTextContent("0.00");
  });

  it("pages back through older payouts", async () => {
    const page = Array.from({ length: 20 }, (_, i) => payout(String(1100 - i)));
    api.readerEarnings
      .mockResolvedValueOnce(earnings(page))
      .mockResolvedValueOnce(earnings([payout("1050")]));
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Show older payouts" }));
    expect(await screen.findByText("#1050")).toBeInTheDocument();
    expect(api.readerEarnings).toHaveBeenLastCalledWith(
      READER,
      { before: "1081", limit: 20 },
      expect.anything(),
    );
    expect(screen.queryByRole("button", { name: "Show older payouts" })).toBeNull();
  });

  it("offers a retry when payouts fail to load", async () => {
    api.readerEarnings
      .mockRejectedValueOnce(new ApiError(0, "network", "offline"))
      .mockResolvedValueOnce(earnings([payout("1039")]));
    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("#1039")).toBeInTheDocument();
  });

  it("warns when the wallet cannot receive USDC", async () => {
    api.readerEarnings.mockResolvedValue(earnings([]));
    setup(async () => null);
    expect(await screen.findByRole("alert")).toHaveTextContent("no USDC trustline");
    expect(screen.getByText("No USDC trustline")).toBeInTheDocument();
  });

  it("says when the balance cannot be read", async () => {
    api.readerEarnings.mockResolvedValue(earnings([]));
    setup(async () => {
      throw new Error("offline");
    });
    expect(await screen.findByText("Unavailable")).toBeInTheDocument();
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
