// One function per backend route. Each validates the answer with its schema.
import { z } from "zod";
import type { CaseStatus } from "@/lib/domain";
import { request } from "./http";
import {
  caseDetailSchema,
  caseListSchema,
  challengeSchema,
  meSchema,
  readerOfferSchema,
  sessionSchema,
  studySchema,
  uploadResultSchema,
} from "./schemas";

export interface CaseFilters {
  status?: CaseStatus;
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

  listCases: (filters: CaseFilters, signal?: AbortSignal) =>
    request(`/v1/cases${query({ ...filters })}`, caseListSchema, { signal }),

  getCase: (id: string, signal?: AbortSignal) =>
    request(`/v1/cases/${encodeURIComponent(id)}`, caseDetailSchema, { signal }),

  readerOffers: (address: string, signal?: AbortSignal) =>
    request(
      `/v1/readers/${encodeURIComponent(address)}/offers`,
      z.object({ offers: z.array(readerOfferSchema) }),
      { signal },
    ),

  uploadStudy: (token: string, modality: number, files: readonly File[]) => {
    const form = new FormData();
    form.set("modality", String(modality));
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
