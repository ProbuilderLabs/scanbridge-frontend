import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "@/lib/api/http";
import type { Me, Report, Session, Study } from "@/lib/api/schemas";
import { ChainError } from "@/lib/chain/send";
import { loadDraft, saveDraft } from "@/lib/report/drafts";
import { emptyDraft, reportHash } from "@/lib/report/model";
import { loadMeasures, measureKey, saveMeasures } from "@/lib/viewer/measure-store";
import { makeCase, READER } from "@/test/fixtures";
import { Workstation, type WorkstationActions } from "./Workstation";

const api = vi.hoisted(() => ({
  getCase: vi.fn(),
  studyForCase: vi.fn(),
  getReport: vi.fn(),
  saveReport: vi.fn(),
  studyFile: vi.fn(),
}));
vi.mock("@/lib/api/endpoints", () => ({ api }));
vi.mock("@/lib/viewer/load", () => ({
  loadFile: async () => ({
    kind: "image",
    frames: 1,
    raster: {
      width: 2,
      height: 2,
      channels: 1,
      data: new Float32Array(4),
      range: { min: 0, max: 1 },
      window: null,
      inverted: false,
    },
  }),
}));

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

const session: Session = { token: "t", account: READER, expiresAt: new Date(Date.now() + 3e6) };
const me = {
  account: READER,
  facility: null,
  reader: { displayName: "Dr Ama Mensah", available: true, timezone: "UTC", modalities: 3 },
} as unknown as Me;

const study: Study = {
  studyId: "8d1c0a52-7f0e-4c43-9d29-2f8a4d6b3e10",
  role: "reader",
  caseId: "1050",
  studyHash: "a".repeat(64),
  manifest: {
    version: 1,
    modality: 1,
    files: [{ index: 0, kind: "dicom", bytes: 1000, sha256: "b".repeat(64) }],
  },
  brief: { region: "Chest", question: "Pneumothorax after the chest drain came out?" },
};

const claimed = makeCase({
  id: "1050",
  status: "Claimed",
  readerAddress: READER,
  urgency: "Urgent",
  deadline: new Date(Date.now() + 2 * 3_600_000),
});

function setup(actions: Partial<WorkstationActions> = {}) {
  const all: WorkstationActions = {
    submit: vi.fn(async (_id, _hash, onStep) => {
      onStep("sign");
      return {};
    }),
    ...actions,
  };
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <Workstation caseId="1050" session={session} me={me} actions={all} />
    </QueryClientProvider>,
  );
  return all;
}

const sign = () => fireEvent.click(screen.getByRole("button", { name: "Sign and submit" }));
const impression = () => screen.getByLabelText(/Impression/);

beforeEach(() => {
  vi.clearAllMocks();
  localStorage.clear();
  api.getCase.mockResolvedValue({ case: claimed, offers: [] });
  api.studyForCase.mockResolvedValue(study);
  api.getReport.mockRejectedValue(new ApiError(404, "not_found"));
  api.studyFile.mockResolvedValue(new Uint8Array(4));
  api.saveReport.mockImplementation(async (_token: string, report: Report) => ({
    reportHash: await reportHash(report),
  }));
});

describe("Workstation", () => {
  it("shows the study, the facility's question and the time left", async () => {
    setup();
    expect(await screen.findByText(/Pneumothorax after the chest drain/)).toBeInTheDocument();
    expect(screen.getByText(/left to report/)).toBeInTheDocument();
    expect(await screen.findByRole("application")).toBeInTheDocument();
    expect(screen.getAllByText(/Viewed by Dr Ama Mensah · GCQ2…3JHL/).length).toBeGreaterThan(0);
    expect(api.studyFile).toHaveBeenCalledWith("t", study.studyId, 0, expect.any(AbortSignal));
  });

  it("saves the report, checks the hash and signs it in the wallet", async () => {
    const actions = setup();
    fireEvent.change(await screen.findByLabelText("Lungs"), {
      target: { value: "Small right apical pneumothorax." },
    });
    fireEvent.change(impression(), { target: { value: "Small right pneumothorax." } });
    sign();

    expect(await screen.findByText(/Report submitted/)).toBeInTheDocument();
    const report = api.saveReport.mock.calls[0]?.[1] as Report;
    expect(report).toMatchObject({
      caseId: "1050",
      reader: READER,
      modality: 1,
      findings: [{ label: "Lungs", text: "Small right apical pneumothorax." }],
    });
    expect(actions.submit).toHaveBeenCalledWith(
      "1050",
      await reportHash(report),
      expect.any(Function),
    );
    expect(impression()).toBeDisabled();
    expect(loadDraft(READER, "1050")).toBeNull();
  });

  it("adds a measurement to the findings and forgets measurements once signed", async () => {
    const key = measureKey(READER, "1050", 0);
    saveMeasures(key, {
      measurements: [
        {
          id: "m1",
          kind: "length",
          name: "Length 1",
          points: [
            { x: 0, y: 0 },
            { x: 30, y: 40 },
          ],
        },
      ],
      calibration: null,
    });
    setup();
    fireEvent.change(await screen.findByLabelText("Lungs"), { target: { value: "Clear" } });
    fireEvent.click(await screen.findByRole("button", { name: "Add to report" }));
    expect(screen.getByLabelText("Lungs")).toHaveValue("Clear. Length 1: 50 px (image 1)");

    fireEvent.change(impression(), { target: { value: "Normal." } });
    sign();
    expect(await screen.findByText(/Report submitted/)).toBeInTheDocument();
    expect(loadMeasures(key).measurements).toEqual([]);
    expect(screen.queryByRole("button", { name: "Add to report" })).toBeNull();
  });

  it("signs nothing when the server's hash differs", async () => {
    api.saveReport.mockResolvedValue({ reportHash: "0".repeat(64) });
    const actions = setup();
    fireEvent.change(await screen.findByLabelText(/Impression/), { target: { value: "Normal." } });
    sign();
    expect(await screen.findByRole("alert")).toHaveTextContent("does not match");
    expect(actions.submit).not.toHaveBeenCalled();
  });

  it("explains a refused transaction and keeps the draft", async () => {
    setup({
      submit: async () => {
        throw new ChainError("contract", "The report deadline has passed.");
      },
    });
    fireEvent.change(await screen.findByLabelText(/Impression/), { target: { value: "Normal." } });
    sign();
    expect(await screen.findByRole("alert")).toHaveTextContent("The report deadline has passed.");
    expect(impression()).not.toBeDisabled();
    await waitFor(() => expect(loadDraft(READER, "1050")?.draft.impression).toBe("Normal."));
  });

  it("picks up a draft left on this device", async () => {
    saveDraft(READER, "1050", { ...emptyDraft(1), impression: "Half written" }, Date.now());
    setup();
    expect(await screen.findByLabelText(/Impression/)).toHaveValue("Half written");
    expect(screen.getByText(/Draft saved on this device/)).toBeInTheDocument();
  });

  it("shows a submitted report read only with its onchain check", async () => {
    api.getCase.mockResolvedValue({ case: { ...claimed, status: "Reported" }, offers: [] });
    api.getReport.mockResolvedValue({
      report: {
        version: 1,
        caseId: "1050",
        modality: 1,
        reader: READER,
        technique: "",
        findings: [],
        impression: "Normal chest.",
        critical: false,
        signedAt: "2026-12-08T10:00:00.000Z",
      },
      reportHash: "c".repeat(64),
      onchainHash: "c".repeat(64),
      verified: true,
    });
    setup();
    expect(await screen.findByText(/matches the hash onchain/)).toBeInTheDocument();
    expect(impression()).toHaveValue("Normal chest.");
    expect(impression()).toBeDisabled();
    expect(screen.queryByText(/left to report/)).toBeNull();
  });

  it("says when the case is not the reader's", async () => {
    api.studyForCase.mockRejectedValue(new ApiError(404, "not_found"));
    setup();
    expect(await screen.findByText(/not assigned to you/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Try again" })).toBeNull();
  });
});
