import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { CaseHistory } from "@/lib/api/schemas";
import { CaseTimeline, describeHistoryEvent } from "./CaseTimeline";

const api = vi.hoisted(() => ({ caseHistory: vi.fn() }));
vi.mock("@/lib/api/endpoints", () => ({ api }));

const TX = "200258b27ff143cd55ac1f3c22082b26db2a2f8f84d13976d81b54a34e418967";

function setup() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <CaseTimeline caseId="42" token="tok-123" />
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  vi.clearAllMocks();
});

describe("describeHistoryEvent", () => {
  it("maps known chain kinds to plain sentences and falls back to raw name for unknown kinds", () => {
    expect(
      describeHistoryEvent({
        source: "chain",
        kind: "case_opened",
        time: "2026-12-08T10:00:00.000Z",
        txHash: TX,
      }),
    ).toBe("Case opened on the contract");

    expect(
      describeHistoryEvent({
        source: "chain",
        kind: "custom_future_event",
        time: "2026-12-08T10:00:00.000Z",
        txHash: TX,
      }),
    ).toBe("custom_future_event");
  });
});

describe("CaseTimeline", () => {
  it("renders loading state then events with plain sentences, time, and explorer link", async () => {
    const payload: CaseHistory = {
      caseId: "42",
      events: [
        {
          source: "chain",
          kind: "case_opened",
          time: "2026-12-08T10:00:00.000Z",
          txHash: TX,
        },
        {
          source: "agent",
          agent: "router",
          decision: "offer",
          reason: "Offered to 2 readers: Stat case, readers in daytime first",
          time: "2026-12-08T10:01:00.000Z",
          txHash: null,
        },
        {
          source: "chain",
          kind: "future_unknown_kind",
          time: "2026-12-08T10:05:00.000Z",
          txHash: TX,
        },
      ],
    };
    api.caseHistory.mockResolvedValue(payload);

    setup();
    expect(screen.getByRole("status", { name: "Loading case history" })).toBeInTheDocument();

    expect(await screen.findByText("Case opened on the contract")).toBeInTheDocument();
    expect(
      screen.getByText("Offered to 2 readers: Stat case, readers in daytime first"),
    ).toBeInTheDocument();
    expect(screen.getByText("future_unknown_kind")).toBeInTheDocument();

    const links = screen.getAllByRole("link");
    expect(links[0]).toHaveAttribute("href", `https://stellar.expert/explorer/testnet/tx/${TX}`);
  });

  it("renders empty state when no events exist", async () => {
    api.caseHistory.mockResolvedValue({ caseId: "42", events: [] });
    setup();
    expect(await screen.findByText("No history events recorded yet.")).toBeInTheDocument();
  });

  it("renders error state and retries on click", async () => {
    api.caseHistory.mockRejectedValueOnce(new Error("network down")).mockResolvedValueOnce({
      caseId: "42",
      events: [
        {
          source: "chain",
          kind: "case_paid",
          time: "2026-12-08T11:00:00.000Z",
          txHash: TX,
        },
      ],
    });

    setup();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByText("Paid out to the reader")).toBeInTheDocument();
  });
});
