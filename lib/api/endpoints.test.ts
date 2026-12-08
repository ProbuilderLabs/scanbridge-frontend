import { afterEach, describe, expect, it, vi } from "vitest";
import { api } from "./endpoints";

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { "content-type": "application/json" } });

const backendCase = {
  id: "1042",
  facilityAddress: "GFAC",
  readerAddress: null,
  modality: 1,
  jurisdiction: "NG",
  urgency: "Stat",
  price: "250000000",
  status: "Open",
  deadline: "2026-12-08T03:04:00.000Z",
  reportHash: null,
  disputeReasonHash: null,
  readerAmount: null,
  facilityRefund: null,
  fee: null,
  openedAt: "2026-12-08T02:04:00.000Z",
  settledAt: null,
  updatedAt: "2026-12-08T02:04:00.000Z",
};

function stub(body: unknown) {
  const fetchMock = vi.fn(async () => json(body));
  vi.stubGlobal("fetch", fetchMock);
  return () => (fetchMock.mock.calls[0] as unknown as [string, RequestInit])[0];
}

describe("api", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("lists cases with only the filters given and parses dates", async () => {
    const url = stub({ cases: [backendCase], next: null });
    const list = await api.listCases({ facility: "GFAC", status: "Open", limit: 20 });
    expect(url()).toMatch(/\/v1\/cases\?facility=GFAC&status=Open&limit=20$/);
    expect(list.cases[0]?.deadline).toEqual(new Date("2026-12-08T03:04:00.000Z"));
    expect(list.cases[0]?.price).toBe("250000000");
  });

  it("sends several statuses as one comma separated filter", async () => {
    const url = stub({ cases: [], next: null });
    await api.listCases({ facility: "GFAC", status: ["Paid", "Refunded", "Split"], before: "90" });
    expect(url()).toMatch(/\?facility=GFAC&status=Paid%2CRefunded%2CSplit&before=90$/);
  });

  it("reads a facility summary with every status counted", async () => {
    const url = stub({
      counts: { Open: 2, Claimed: 1, Reported: 1, Disputed: 0, Paid: 5, Refunded: 1, Split: 0 },
      held: "790000000",
    });
    const summary = await api.facilitySummary("GFAC");
    expect(url()).toMatch(/\/v1\/facilities\/GFAC\/summary$/);
    expect(summary.counts.Reported).toBe(1);

    stub({ counts: { Open: 2 }, held: "0" });
    await expect(api.facilitySummary("GFAC")).rejects.toMatchObject({ code: "bad_response" });
  });

  it("reads the signed in reader's offers with brief and report window", async () => {
    const fetchMock = vi.fn(async () =>
      json({
        offers: [
          {
            caseId: "1050",
            modality: 1,
            jurisdiction: "NG",
            urgency: "Urgent",
            price: "240000000",
            claimBy: "2026-12-08T12:00:00.000Z",
            until: "2026-12-08T11:10:00.000Z",
            brief: { region: "Chest", question: "Pneumothorax?" },
            reportWindow: 14400,
          },
        ],
      }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const { offers } = await api.myOffers("tok");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/v1\/me\/offers$/);
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer tok");
    expect(offers[0]?.until).toBeInstanceOf(Date);
    expect(offers[0]?.brief?.question).toBe("Pneumothorax?");
  });

  it("reads a case with its shortlist", async () => {
    stub({ case: backendCase, offers: [{ reader: "GR", until: "2026-12-08T02:20:00.000Z" }] });
    const detail = await api.getCase("1042");
    expect(detail.offers[0]?.until).toBeInstanceOf(Date);
  });

  it("rejects a case with an unknown status", async () => {
    stub({ case: { ...backendCase, status: "Lost" }, offers: [] });
    await expect(api.getCase("1042")).rejects.toMatchObject({ code: "bad_response" });
  });

  it("uploads studies as multipart with the token", async () => {
    const fetchMock = vi.fn(async () =>
      json({ studyId: "s", studyHash: "a".repeat(64), files: 1, duplicate: false }, 201),
    );
    vi.stubGlobal("fetch", fetchMock);
    const file = new File([new Uint8Array([1])], "scan.png");
    await api.uploadStudy("tok", 1, [file]);
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    const body = init.body as FormData;
    expect(body.get("modality")).toBe("1");
    expect(body.getAll("file")).toHaveLength(1);
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer tok");
    expect(body.has("region")).toBe(false);

    await api.uploadStudy("tok", 1, [file], { region: " Chest, PA ", question: "TB?" });
    const second = (fetchMock.mock.calls[1] as unknown as [string, RequestInit])[1]
      .body as FormData;
    expect(second.get("region")).toBe("Chest, PA");
    expect(second.get("question")).toBe("TB?");
  });
});
