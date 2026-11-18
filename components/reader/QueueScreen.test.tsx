import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/http";
import type { Me, MyOffer, Session } from "@/lib/api/schemas";
import { ChainError } from "@/lib/chain/send";
import { makeCase, READER } from "@/test/fixtures";
import { type QueueActions, QueueScreen } from "./QueueScreen";

const api = vi.hoisted(() => ({ myOffers: vi.fn(), listCases: vi.fn() }));
vi.mock("@/lib/api/endpoints", () => ({ api }));

const session: Session = {
  token: "t",
  account: READER,
  expiresAt: new Date(Date.now() + 3_600_000),
};
const me = (available = true) =>
  ({
    account: READER,
    facility: null,
    reader: { displayName: "Dr Ama Mensah", available, timezone: "Africa/Accra", modalities: 3 },
  }) as unknown as Me;

const offer = (caseId: string): MyOffer => ({
  caseId,
  modality: 1,
  jurisdiction: "NG",
  urgency: "Urgent",
  price: "240000000",
  claimBy: new Date(Date.now() + 3_600_000),
  until: new Date(Date.now() + 10 * 60_000),
  brief: { region: "Chest", question: `Question for ${caseId}` },
  reportWindow: 4 * 3600,
});

function setup(actions: Partial<QueueActions> = {}, available = true) {
  const all: QueueActions = {
    claim: vi.fn(async (_id, onStep) => {
      onStep("sign");
      return {};
    }),
    setAvailable: vi.fn(async () => ({})),
    ...actions,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <QueueScreen session={session} me={me(available)} actions={all} />
    </QueryClientProvider>,
  );
  return all;
}

beforeEach(() => {
  vi.clearAllMocks();
  api.myOffers.mockResolvedValue({ offers: [offer("1050"), offer("1049")] });
  api.listCases.mockResolvedValue({ cases: [], next: null });
});

describe("QueueScreen", () => {
  it("claims an offer, confirms it and takes it off the list", async () => {
    const actions = setup();
    fireEvent.click(await screen.findByRole("button", { name: "Claim case 1050" }));
    expect(await screen.findByRole("status")).toHaveTextContent(
      "Case #1050 is yours. The report is due within 4 h.",
    );
    expect(actions.claim).toHaveBeenCalledWith("1050", expect.any(Function));
    expect(screen.queryByText("Question for 1050")).toBeNull();
    expect(screen.getByText("Question for 1049")).toBeInTheDocument();
    expect(api.listCases).toHaveBeenCalledWith(
      { reader: READER, status: "Claimed", limit: 50 },
      expect.anything(),
    );
  });

  it("keeps the offer and says why when a claim fails", async () => {
    setup({
      claim: vi.fn(async () =>
        Promise.reject(new ChainError("contract", "Another reader claimed this case first.")),
      ),
    });
    fireEvent.click(await screen.findByRole("button", { name: "Claim case 1049" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Another reader claimed this case first.",
    );
    expect(screen.getByText("Question for 1049")).toBeInTheDocument();
  });

  it("explains an empty queue differently when the reader is away", async () => {
    api.myOffers.mockResolvedValue({ offers: [] });
    setup({}, false);
    expect(await screen.findByText("You are not taking cases")).toBeInTheDocument();
    expect(
      screen.getByText("Nothing claimed. Cases you claim stay here until you report."),
    ).toBeInTheDocument();
  });

  it("switches availability once the wallet confirms, and reports a refusal", async () => {
    const setAvailable = vi
      .fn()
      .mockResolvedValueOnce({})
      .mockRejectedValueOnce(new ChainError("contract", "The registry refused the change."));
    setup({ setAvailable });
    const toggle = await screen.findByRole("switch");
    fireEvent.click(toggle);
    await waitFor(() => expect(toggle).toHaveAttribute("aria-checked", "false"));
    expect(setAvailable).toHaveBeenCalledWith(false, expect.any(Function));
    fireEvent.click(toggle);
    expect(await screen.findByRole("alert")).toHaveTextContent("The registry refused the change.");
    expect(toggle).toHaveAttribute("aria-checked", "false");
  });

  it("lists held cases and offers a retry when offers fail", async () => {
    api.listCases.mockResolvedValue({
      cases: [makeCase({ id: "1047", status: "Claimed", readerAddress: READER })],
      next: null,
    });
    api.myOffers.mockRejectedValueOnce(new ApiError(503, "down", "down"));
    setup();
    expect(await screen.findByRole("link", { name: "Open #1047" })).toBeInTheDocument();
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("button", { name: "Claim case 1050" })).toBeInTheDocument();
  });
});
