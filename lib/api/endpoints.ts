// One function per backend route. Each validates the answer with its schema.
import { z } from "zod";
import type { CaseStatus } from "@/lib/domain";
import { request } from "./http";
import {
  caseDetailSchema,
  caseListSchema,
  challengeSchema,
  facilitySummarySchema,
  meSchema,
  myOfferSchema,
  readerOfferSchema,
  readerSchema,
  sessionSchema,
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

  linkStudy: (token: string, studyId: string, caseId: string) =>
    request(
      `/v1/studies/${encodeURIComponent(studyId)}/case`,
      z.object({ studyId: z.string(), caseId: z.string() }),
      { method: "POST", body: { caseId }, token },
    ),

  getStudy: (token: string, studyId: string, signal?: AbortSignal) =>
    request(`/v1/studies/${encodeURIComponent(studyId)}`, studySchema, { token, signal }),
};
