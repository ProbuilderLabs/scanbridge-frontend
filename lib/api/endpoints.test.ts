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

  it("reads a reader's earnings with paging and dated payouts", async () => {
    const empty = { count: 0, gross: "0" };
    const url = stub({
      paid: { total: "310000000", cases: 3 },
      months: [{ month: "2026-12", total: "220000000", cases: 2 }],
      inProgress: { Claimed: { count: 1, gross: "300000000" }, Reported: empty, Disputed: empty },
      payouts: [
        {
          caseId: "22",
          modality: 1,
          urgency: "Routine",
          status: "Split",
          price: "100000000",
          readerAmount: "40000000",
          settledAt: "2026-12-01T00:00:02.000Z",
          settledTx: null,
        },
      ],
    });
    const earnings = await api.readerEarnings("GREADER", { before: "21", limit: 2 });
    expect(url()).toMatch(/\/v1\/readers\/GREADER\/earnings\?before=21&limit=2$/);
    expect(earnings.payouts[0]?.settledAt).toEqual(new Date("2026-12-01T00:00:02.000Z"));
    expect(earnings.inProgress.Claimed.gross).toBe("300000000");

    stub({ paid: { total: "0", cases: 0 }, months: [], inProgress: {}, payouts: [] });
    await expect(api.readerEarnings("GREADER")).rejects.toMatchObject({ code: "bad_response" });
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

  it("makes a study from finished uploads as JSON", async () => {
    const fetchMock = vi.fn(async () =>
      json({ studyId: "s", studyHash: "a".repeat(64), files: 2, duplicate: false }, 201),
    );
    vi.stubGlobal("fetch", fetchMock);
    const result = await api.studyFromUploads("tok", 1, ["u1", "u2"], {
      region: " Chest ",
      question: " ",
    });
    expect(result.files).toBe(2);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/v1\/studies$/);
    expect(new Headers(init.headers).get("content-type")).toBe("application/json");
    expect(JSON.parse(init.body as string)).toEqual({
      modality: 1,
      uploads: ["u1", "u2"],
      region: "Chest",
    });
  });

  it("reads the study behind a case and a file's bytes with the token", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith("/files/0")
        ? new Response(new Uint8Array([1, 2, 3]), { status: 200 })
        : json({
            studyId: "8d1c0a52-7f0e-4c43-9d29-2f8a4d6b3e10",
            role: "reader",
            caseId: "1050",
            studyHash: "a".repeat(64),
            manifest: {
              version: 1,
              modality: 1,
              files: [{ index: 0, kind: "dicom", bytes: 3, sha256: "b".repeat(64) }],
            },
            brief: { region: "Chest", question: null },
          }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const study = await api.studyForCase("tok", "1050");
    expect(fetchMock.mock.calls[0]?.[0]).toMatch(/\/v1\/cases\/1050\/study$/);
    expect(study.manifest.files[0]?.kind).toBe("dicom");

    const bytes = await api.studyFile("tok", study.studyId, 0);
    const [url, init] = fetchMock.mock.calls[1] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/files\/0$/);
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer tok");
    expect([...bytes]).toEqual([1, 2, 3]);
  });

  it("turns a refused file into an ApiError instead of bytes", async () => {
    vi.stubGlobal("fetch", async () => json({ error: "not_found" }, 404));
    await expect(api.studyFile("tok", "s", 3)).rejects.toMatchObject({
      status: 404,
      code: "not_found",
    });
  });

  const report = {
    version: 1 as const,
    caseId: "1050",
    modality: 1,
    reader: "GREADER",
    technique: "PA erect",
    findings: [{ label: "Lungs", text: "Clear." }],
    impression: "Normal chest.",
    critical: false,
    signedAt: "2026-12-08T10:00:00.000Z",
  };

  it("saves a report with PUT and returns the hash to sign", async () => {
    const fetchMock = vi.fn(async () => json({ reportHash: "c".repeat(64) }));
    vi.stubGlobal("fetch", fetchMock);
    const { reportHash } = await api.saveReport("tok", report);
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/v1\/cases\/1050\/report$/);
    expect(init.method).toBe("PUT");
    expect(JSON.parse(init.body as string)).toEqual(report);
    expect(reportHash).toBe("c".repeat(64));
  });

  it("reads a stored report with its onchain check, and explains a locked one", async () => {
    stub({ report, reportHash: "c".repeat(64), onchainHash: "c".repeat(64), verified: true });
    const stored = await api.getReport("tok", "1050");
    expect(stored.verified).toBe(true);
    expect(stored.report.findings[0]?.label).toBe("Lungs");

    vi.stubGlobal("fetch", async () =>
      json(
        { error: "locked", reason: "the report can only change while the case is claimed" },
        409,
      ),
    );
    await expect(api.saveReport("tok", report)).rejects.toMatchObject({
      status: 409,
      code: "locked",
    });
  });

  it("acknowledges a critical finding and lists those still waiting", async () => {
    const fetchMock = vi.fn(async (url: string) =>
      url.endsWith("/acknowledge")
        ? json({ acknowledgedAt: "2026-12-08T03:00:00.000Z", acknowledgedBy: "GFAC" })
        : json({
            critical: [
              {
                caseId: "1050",
                modality: 1,
                urgency: "Stat",
                reportedAt: "2026-12-08T02:40:00.000Z",
              },
            ],
          }),
    );
    vi.stubGlobal("fetch", fetchMock);
    const ack = await api.acknowledgeReport("tok", "1050");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/\/v1\/cases\/1050\/report\/acknowledge$/);
    expect(init.method).toBe("POST");
    expect(ack.acknowledgedAt).toEqual(new Date("2026-12-08T03:00:00.000Z"));

    const { critical } = await api.criticalAlerts("tok");
    expect(fetchMock.mock.calls[1]?.[0]).toMatch(/\/v1\/me\/critical$/);
    expect(critical[0]?.reportedAt).toBeInstanceOf(Date);
  });

  it("reads acknowledgement fields on a report, and their absence", async () => {
    const base = { report, reportHash: "c".repeat(64), onchainHash: null, verified: false };
    stub(base);
    expect((await api.getReport("tok", "1050")).acknowledgedAt).toBeNull();
    stub({ ...base, acknowledgedAt: "2026-12-08T03:00:00.000Z", acknowledgedBy: "GFAC" });
    expect((await api.getReport("tok", "1050")).acknowledgedBy).toBe("GFAC");
  });

  it("asks whether sign ups are approved straight away", async () => {
    const url = stub({ autoApprove: true });
    expect(await api.onboardingInfo()).toEqual({ autoApprove: true });
    expect(url()).toMatch(/\/v1\/onboarding$/);
  });

  it("sends the profile after registering, and explains a mismatch", async () => {
    const profile = { role: "facility", name: "Lagos Harbour", country: "NG" } as const;
    const fetchMock = vi.fn(async () => json({ status: "Active" }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await api.submitOnboarding("tok", profile)).toEqual({ status: "Active" });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body as string)).toEqual(profile);
    expect(new Headers(init.headers).get("authorization")).toBe("Bearer tok");

    vi.stubGlobal("fetch", async () =>
      json(
        { error: "mismatch", reason: "profile does not match the registered profile hash" },
        422,
      ),
    );
    await expect(api.submitOnboarding("tok", profile)).rejects.toMatchObject({
      status: 422,
      code: "mismatch",
    });
  });
});
