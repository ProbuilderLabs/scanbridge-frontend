import type { CaseFilters } from "./endpoints";

/** Query keys in one place, so invalidation always hits the right entries. */
export const keys = {
  me: (account: string | null) => ["me", account] as const,
  onboardingInfo: ["onboarding-info"] as const,
  cases: (filters: CaseFilters) => ["cases", filters] as const,
  allCases: ["cases"] as const,
  case: (id: string) => ["case", id] as const,
  caseHistory: (id: string) => ["case-history", id] as const,
  reader: (address: string) => ["reader", address] as const,
  facilitySummary: (address: string) => ["facility-summary", address] as const,
  earnings: (address: string, limit: number) => ["earnings", address, limit] as const,
  allEarnings: ["earnings"] as const,
  usdcBalance: (account: string) => ["usdc-balance", account] as const,
  myOffers: (account: string) => ["my-offers", account] as const,
  readerOffers: (address: string) => ["reader-offers", address] as const,
  study: (id: string) => ["study", id] as const,
  caseStudy: (caseId: string) => ["case-study", caseId] as const,
  studyFile: (studyId: string, index: number) => ["study-file", studyId, index] as const,
  report: (caseId: string) => ["report", caseId] as const,
  criticalAlerts: (account: string) => ["critical-alerts", account] as const,
};
