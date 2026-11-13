import type { CaseFilters } from "./endpoints";

/** Query keys in one place, so invalidation always hits the right entries. */
export const keys = {
  me: (account: string | null) => ["me", account] as const,
  cases: (filters: CaseFilters) => ["cases", filters] as const,
  allCases: ["cases"] as const,
  case: (id: string) => ["case", id] as const,
  reader: (address: string) => ["reader", address] as const,
  facilitySummary: (address: string) => ["facility-summary", address] as const,
  myOffers: (account: string) => ["my-offers", account] as const,
  readerOffers: (address: string) => ["reader-offers", address] as const,
  study: (id: string) => ["study", id] as const,
};
