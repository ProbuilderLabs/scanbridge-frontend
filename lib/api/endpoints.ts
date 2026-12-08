// One function per backend route. Each validates the answer with its schema.
import { z } from "zod";
import type { CaseStatus } from "@/lib/domain";
import type { Profile } from "@/lib/onboarding/profile";
import { request, requestBytes } from "./http";
import {
  acknowledgementSchema,
  caseDetailSchema,
  caseHistorySchema,
  caseListSchema,
  challengeSchema,
  criticalAlertSchema,
  earningsSchema,
  facilitySummarySchema,
  meSchema,
  myOfferSchema,
  onboardingInfoSchema,
  onboardingResultSchema,
  type Report,
  readerOfferSchema,
  readerSchema,
  savedReportSchema,
  sessionSchema,
  storedReportSchema,
  studySchema,
  uploadResultSchema,
} from "./schemas";

export interface CaseFilters {
  /** One status, or several sent as a comma separated list. */
  status?: CaseStatus | readonly CaseStatus[];
  facility?: string;
  reader?: string;
  before?: string;
  limit?: number;
}

function query(params: Record<string, string | number | undefined>): string {
  const entries = Object.entries(params).filter(
    (e): e is [string, string | number] => e[1] !== undefined,
  );
  return entries.length ? `?${new URLSearchParams(entries.map(([k, v]) => [k, String(v)]))}` : "";
}

export const api = {
  challenge: (account: string) => request(`/v1/auth${query({ account })}`, challengeSchema),

  signIn: (transaction: string) =>
    request("/v1/auth", sessionSchema, { method: "POST", body: { transaction } }),

  me: (token: string, signal?: AbortSignal) => request("/v1/me", meSchema, { token, signal }),

  onboardingInfo: (signal?: AbortSignal) =>
    request("/v1/onboarding", onboardingInfoSchema, { signal }),

  /** After registering onchain: the API checks the profile hashes to the onchain record. */
  submitOnboarding: (token: string, profile: Profile) =>
    request("/v1/onboarding", onboardingResultSchema, { method: "POST", body: profile, token }),

  listCases: ({ facility, reader, status, before, limit }: CaseFilters, signal?: AbortSignal) => {
    const statuses = typeof status === "string" ? status : status?.join(",");
    return request(
      `/v1/cases${query({ facility, reader, status: statuses, before, limit })}`,
      caseListSchema,
      { signal },
    );
  },

  getCase: (id: string, signal?: AbortSignal) =>
    request(`/v1/cases/${encodeURIComponent(id)}`, caseDetailSchema, { signal }),

  reader: (address: string, signal?: AbortSignal) =>
    request(`/v1/readers/${encodeURIComponent(address)}`, z.object({ reader: readerSchema }), {
      signal,
    }),

  facilitySummary: (address: string, signal?: AbortSignal) =>
    request(`/v1/facilities/${encodeURIComponent(address)}/summary`, facilitySummarySchema, {
      signal,
    }),

  /** Payouts newest first; `before` is the last case id already shown. */
  readerEarnings: (
    address: string,
    { before, limit }: { before?: string; limit?: number } = {},
    signal?: AbortSignal,
  ) =>
    request(
      `/v1/readers/${encodeURIComponent(address)}/earnings${query({ before, limit })}`,
      earningsSchema,
      { signal },
    ),

  myOffers: (token: string, signal?: AbortSignal) =>
    request("/v1/me/offers", z.object({ offers: z.array(myOfferSchema) }), { token, signal }),

  readerOffers: (address: string, signal?: AbortSignal) =>
    request(
      `/v1/readers/${encodeURIComponent(address)}/offers`,
      z.object({ offers: z.array(readerOfferSchema) }),
      { signal },
    ),

  uploadStudy: (
    token: string,
    modality: number,
    files: readonly File[],
    brief: { region?: string; question?: string } = {},
  ) => {
    const form = new FormData();
    form.set("modality", String(modality));
    if (brief.region?.trim()) form.set("region", brief.region.trim());
    if (brief.question?.trim()) form.set("question", brief.question.trim());
    for (const file of files) form.append("file", file, file.name);
    return request("/v1/studies", uploadResultSchema, { method: "POST", body: form, token });
  },

  /** Turns finished resumable uploads into a study, files in the order given. */
  studyFromUploads: (
    token: string,
    modality: number,
    uploads: readonly string[],
    brief: { region?: string; question?: string } = {},
  ) =>
    request("/v1/studies", uploadResultSchema, {
      method: "POST",
      token,
      body: {
        modality,
        uploads,
        region: brief.region?.trim() || undefined,
        question: brief.question?.trim() || undefined,
      },
    }),

  linkStudy: (token: string, studyId: string, caseId: string) =>
    request(
      `/v1/studies/${encodeURIComponent(studyId)}/case`,
      z.object({ studyId: z.string(), caseId: z.string() }),
      { method: "POST", body: { caseId }, token },
    ),

  getStudy: (token: string, studyId: string, signal?: AbortSignal) =>
    request(`/v1/studies/${encodeURIComponent(studyId)}`, studySchema, { token, signal }),

  /** The study behind a case: for its reader, or the facility that sent it. */
  studyForCase: (token: string, caseId: string, signal?: AbortSignal) =>
    request(`/v1/cases/${encodeURIComponent(caseId)}/study`, studySchema, { token, signal }),

  studyFile: (token: string, studyId: string, index: number, signal?: AbortSignal) =>
    requestBytes(`/v1/studies/${encodeURIComponent(studyId)}/files/${index}`, { token, signal }),

  /** Stores the report and returns the hash the reader then signs onchain. */
  saveReport: (token: string, report: Report) =>
    request(`/v1/cases/${encodeURIComponent(report.caseId)}/report`, savedReportSchema, {
      method: "PUT",
      body: report,
      token,
    }),

  getReport: (token: string, caseId: string, signal?: AbortSignal) =>
    request(`/v1/cases/${encodeURIComponent(caseId)}/report`, storedReportSchema, {
      token,
      signal,
    }),

  /** The facility confirms it has acted on a critical finding. */
  acknowledgeReport: (token: string, caseId: string) =>
    request(`/v1/cases/${encodeURIComponent(caseId)}/report/acknowledge`, acknowledgementSchema, {
      method: "POST",
      token,
    }),

  caseHistory: (token: string, caseId: string, signal?: AbortSignal) =>
    request(`/v1/cases/${encodeURIComponent(caseId)}/history`, caseHistorySchema, {
      token,
      signal,
    }),

  criticalAlerts: (token: string, signal?: AbortSignal) =>
    request("/v1/me/critical", z.object({ critical: z.array(criticalAlertSchema) }), {
      token,
      signal,
    }),
};
