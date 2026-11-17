import type { Report } from "@/lib/api/schemas";

/** Sections a reader fills for each modality, by modality flag. */
export const TEMPLATES: Record<number, { technique: string; findings: readonly string[] }> = {
  1: {
    technique: "e.g. PA erect chest, adequate inspiration",
    findings: ["Lungs", "Pleura", "Heart", "Mediastinum", "Bones and soft tissues"],
  },
  2: {
    technique: "e.g. 12 lead, 25 mm/s, 10 mm/mV",
    findings: [
      "Rate",
      "Rhythm",
      "Axis",
      "PR interval",
      "QRS duration",
      "QT and QTc",
      "ST and T waves",
    ],
  },
};

const GENERIC = { technique: "How the study was done", findings: ["Findings"] };

export const templateFor = (modality: number) => TEMPLATES[modality] ?? GENERIC;

/** Matches the backend's limits, so a report that passes here is accepted there. */
export const REPORT_LIMITS = { technique: 1000, finding: 2000, impression: 4000 };

export interface Draft {
  technique: string;
  /** Text per finding label, in template order. */
  findings: Record<string, string>;
  impression: string;
  critical: boolean;
}

export function emptyDraft(modality: number): Draft {
  const findings = Object.fromEntries(templateFor(modality).findings.map((label) => [label, ""]));
  return { technique: "", findings, impression: "", critical: false };
}

/** What stops the draft from being signed, in the order the form shows it. */
export function problems(draft: Draft): string[] {
  const out: string[] = [];
  if (draft.technique.trim().length > REPORT_LIMITS.technique)
    out.push(`Technique is longer than ${REPORT_LIMITS.technique} characters.`);
  for (const [label, text] of Object.entries(draft.findings)) {
    if (text.trim().length > REPORT_LIMITS.finding)
      out.push(`${label} is longer than ${REPORT_LIMITS.finding} characters.`);
  }
  if (!draft.impression.trim()) out.push("Write an impression.");
  else if (draft.impression.trim().length > REPORT_LIMITS.impression)
    out.push(`The impression is longer than ${REPORT_LIMITS.impression} characters.`);
  return out;
}

/** Findings the reader left empty, to mention before signing. */
export function blankFindings(draft: Draft): string[] {
  return Object.entries(draft.findings)
    .filter(([, text]) => !text.trim())
    .map(([label]) => label);
}

/** The signed report: trimmed, with empty findings left out. */
export function buildReport(
  draft: Draft,
  meta: { caseId: string; modality: number; reader: string; signedAt: Date },
): Report {
  return {
    version: 1,
    caseId: meta.caseId,
    modality: meta.modality,
    reader: meta.reader,
    technique: draft.technique.trim(),
    findings: Object.entries(draft.findings)
      .map(([label, text]) => ({ label, text: text.trim() }))
      .filter((f) => f.text),
    impression: draft.impression.trim(),
    critical: draft.critical,
    signedAt: meta.signedAt.toISOString(),
  };
}

/** Puts a stored report back into the form, keeping the template's order. */
export function draftFromReport(report: Report): Draft {
  const draft = emptyDraft(report.modality);
  for (const f of report.findings) draft.findings[f.label] = f.text;
  return {
    ...draft,
    technique: report.technique,
    impression: report.impression,
    critical: report.critical,
  };
}

/**
 * Canonical JSON as scanbridge-backend writes it (keys sorted, no spaces),
 * so the browser can check the hash it is asked to sign onchain.
 */
export function canonicalJson(value: unknown): string {
  if (value === null) return "null";
  if (typeof value === "string" || typeof value === "boolean") return JSON.stringify(value);
  if (typeof value === "number") {
    if (!Number.isFinite(value)) throw new TypeError("not a finite number");
    return JSON.stringify(value);
  }
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(",")}]`;
  if (typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(",")}}`;
  }
  throw new TypeError(`${typeof value} is not JSON`);
}

export async function reportHash(report: Report): Promise<string> {
  const digest = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(canonicalJson(report)),
  );
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, "0")).join("");
}
