// @vitest-environment node
import { describe, expect, it } from "vitest";
import {
  blankFindings,
  buildReport,
  canonicalJson,
  draftFromReport,
  emptyDraft,
  problems,
  reportHash,
  templateFor,
} from "./model";

const READER = "GBRPYHIL2CI3FNQ4BXLFMNDLFJUNPU2HY3ZMFSHONUCEOASW7QC7OX2H";
const meta = {
  caseId: "1050",
  modality: 1,
  reader: READER,
  signedAt: new Date("2026-12-08T10:00:00.000Z"),
};

describe("templates and drafts", () => {
  it("lays out X-ray by region, ECG by measurement and anything else generically", () => {
    expect(templateFor(1).findings).toContain("Pleura");
    expect(templateFor(2).findings).toContain("QT and QTc");
    expect(templateFor(64).findings).toEqual(["Findings"]);
    expect(Object.keys(emptyDraft(2).findings)).toHaveLength(7);
  });

  it("needs an impression and keeps to the backend's limits", () => {
    const draft = emptyDraft(1);
    expect(problems(draft)).toEqual(["Write an impression."]);
    draft.impression = "Normal chest.";
    expect(problems(draft)).toEqual([]);
    draft.findings.Lungs = "x".repeat(2001);
    expect(problems(draft)).toEqual(["Lungs is longer than 2000 characters."]);
  });

  it("lists findings left blank", () => {
    const draft = emptyDraft(1);
    draft.findings.Lungs = "Clear.";
    expect(blankFindings(draft)).toEqual([
      "Pleura",
      "Heart",
      "Mediastinum",
      "Bones and soft tissues",
    ]);
  });
});

describe("buildReport", () => {
  it("trims text, drops empty findings and round trips into the form", () => {
    const draft = emptyDraft(1);
    draft.technique = "  PA erect chest ";
    draft.findings.Lungs = " Clear. ";
    draft.impression = "Normal chest.\n";
    const report = buildReport(draft, meta);
    expect(report).toEqual({
      version: 1,
      caseId: "1050",
      modality: 1,
      reader: READER,
      technique: "PA erect chest",
      findings: [{ label: "Lungs", text: "Clear." }],
      impression: "Normal chest.",
      critical: false,
      signedAt: "2026-12-08T10:00:00.000Z",
    });
    const back = draftFromReport(report);
    expect(back.findings.Lungs).toBe("Clear.");
    expect(Object.keys(back.findings)).toEqual(Object.keys(draft.findings));
  });
});

describe("hashing", () => {
  it("writes canonical JSON with sorted keys and no spaces", () => {
    expect(canonicalJson({ b: [1, "x", null], a: true, skip: undefined })).toBe(
      '{"a":true,"b":[1,"x",null]}',
    );
    expect(() => canonicalJson({ n: Number.NaN })).toThrow();
  });

  it("gives the same hash as hashCanonical in scanbridge-backend", async () => {
    const draft = emptyDraft(1);
    draft.technique = "PA erect chest";
    draft.findings.Lungs = "Right apical pneumothorax, 2 cm rim. “Ünïcode” check.";
    draft.impression = "Right pneumothorax.";
    draft.critical = true;
    // Computed with packages/crypto hashCanonical for the same report.
    expect(await reportHash(buildReport(draft, meta))).toBe(
      "74b3ebace3ec3144f5f204a1d7351d42bd5618530a7bdb4cd87bc8915812e3f3",
    );
  });
});
