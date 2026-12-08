// Response shapes of scanbridge-backend, validated at the edge so the UI
// never trusts a field it did not check. Amounts and case ids stay strings
// (they do not fit in a JS number); timestamps become Dates.
import { z } from "zod";
import { CASE_STATUSES, URGENCIES } from "@/lib/domain";

const date = z.iso.datetime().transform((s) => new Date(s));
const amount = z.string().regex(/^-?\d+$/);
const address = z.string().min(1);
const recordStatus = z.enum(["Pending", "Active", "Suspended"]);

export const caseSchema = z.object({
  id: z.string(),
  facilityAddress: address,
  readerAddress: address.nullable(),
  modality: z.number().int(),
  jurisdiction: z.string(),
  urgency: z.enum(URGENCIES),
  price: amount,
  status: z.enum(CASE_STATUSES),
  deadline: date.nullable(),
  reportHash: z.string().nullable(),
  readerAmount: amount.nullable(),
  facilityRefund: amount.nullable(),
  fee: amount.nullable(),
  openedAt: date,
  settledAt: date.nullable(),
});
export type Case = z.infer<typeof caseSchema>;

export const caseListSchema = z.object({ cases: z.array(caseSchema), next: z.string().nullable() });
export type CaseList = z.infer<typeof caseListSchema>;

export const caseDetailSchema = z.object({
  case: caseSchema,
  offers: z.array(z.object({ reader: address, until: date })),
});
export type CaseDetail = z.infer<typeof caseDetailSchema>;

export const facilitySchema = z.object({
  accountAddress: address,
  country: z.string(),
  status: recordStatus,
  name: z.string().nullable(),
  registeredAt: date,
});
export type Facility = z.infer<typeof facilitySchema>;

export const readerSchema = z.object({
  accountAddress: address,
  status: recordStatus,
  available: z.boolean(),
  modalities: z.number().int(),
  licenseExpiry: date.nullable(),
  completed: z.number().int(),
  claimExpired: z.number().int(),
  disputesLost: z.number().int(),
  disputesWon: z.number().int(),
  displayName: z.string().nullable(),
  timezone: z.string(),
  registeredAt: date,
});
export type Reader = z.infer<typeof readerSchema>;

export const meSchema = z.object({
  account: address,
  facility: facilitySchema.nullable(),
  reader: readerSchema.nullable(),
});
export type Me = z.infer<typeof meSchema>;

export const facilitySummarySchema = z.object({
  counts: z.object(
    Object.fromEntries(CASE_STATUSES.map((s) => [s, z.number().int()])) as Record<
      (typeof CASE_STATUSES)[number],
      z.ZodNumber
    >,
  ),
  held: amount,
});
export type FacilitySummary = z.infer<typeof facilitySummarySchema>;

const inEscrow = z.object({ count: z.number().int(), gross: amount });

/** What a reader has been paid and what is still in escrow on cases they hold. */
export const earningsSchema = z.object({
  paid: z.object({ total: amount, cases: z.number().int() }),
  /** The last twelve months with payouts, oldest first, as "YYYY-MM" in UTC. */
  months: z.array(
    z.object({ month: z.string().regex(/^\d{4}-\d{2}$/), total: amount, cases: z.number().int() }),
  ),
  inProgress: z.object({ Claimed: inEscrow, Reported: inEscrow, Disputed: inEscrow }),
  payouts: z.array(
    z.object({
      caseId: z.string(),
      modality: z.number().int(),
      urgency: z.enum(URGENCIES),
      status: z.enum(["Paid", "Split"]),
      price: amount,
      readerAmount: amount,
      settledAt: date,
      /** Null for payouts indexed before the transaction was recorded. */
      settledTx: z.string().nullable(),
    }),
  ),
});
export type Earnings = z.infer<typeof earningsSchema>;
export type Payout = Earnings["payouts"][number];

export const readerOfferSchema = z.object({
  caseId: z.string(),
  modality: z.number().int(),
  jurisdiction: z.string(),
  urgency: z.enum(URGENCIES),
  price: amount,
  claimBy: date.nullable(),
  until: date,
});
export type ReaderOffer = z.infer<typeof readerOfferSchema>;

const briefSchema = z.object({ region: z.string().nullable(), question: z.string().nullable() });

/** An offer as the shortlisted reader sees it, with the facility's brief. */
export const myOfferSchema = readerOfferSchema.extend({
  brief: briefSchema.nullable(),
  /** Seconds to report once claimed; null when the contract could not be read. */
  reportWindow: z.number().int().nullable(),
});
export type MyOffer = z.infer<typeof myOfferSchema>;

export const challengeSchema = z.object({
  transaction: z.string(),
  network_passphrase: z.string(),
});

export const sessionSchema = z.object({ token: z.string(), account: address, expiresAt: date });
export type Session = z.infer<typeof sessionSchema>;

export const manifestSchema = z.object({
  version: z.literal(1),
  modality: z.number().int(),
  files: z.array(
    z.object({
      index: z.number().int(),
      kind: z.enum(["dicom", "jpeg", "png", "pdf"]),
      bytes: z.number().int(),
      sha256: z.string(),
    }),
  ),
});

export const uploadResultSchema = z.object({
  studyId: z.string(),
  studyHash: z.string().regex(/^[0-9a-f]{64}$/),
  files: z.number().int(),
  duplicate: z.boolean(),
});
export type UploadResult = z.infer<typeof uploadResultSchema>;

export const studySchema = z.object({
  studyId: z.string(),
  role: z.enum(["facility", "reader"]),
  caseId: z.string().nullable(),
  studyHash: z.string(),
  manifest: manifestSchema,
  brief: briefSchema.nullable().default(null),
});
export type Study = z.infer<typeof studySchema>;

const hex32 = z.string().regex(/^[0-9a-f]{64}$/);

/** A reader's report. Mirrors reportSchema in the backend; its hash goes onchain. */
export const reportSchema = z.object({
  version: z.literal(1),
  caseId: z.string().regex(/^\d{1,19}$/),
  modality: z.number().int().positive(),
  reader: z.string(),
  technique: z.string(),
  findings: z.array(z.object({ label: z.string(), text: z.string() })),
  impression: z.string(),
  critical: z.boolean(),
  signedAt: z.iso.datetime(),
});
export type Report = z.infer<typeof reportSchema>;

export const savedReportSchema = z.object({ reportHash: hex32 });

export const storedReportSchema = z.object({
  report: reportSchema,
  reportHash: hex32,
  /** The hash the contract holds; null until submit_report lands. */
  onchainHash: z.string().nullable(),
  /** The API checked the text hashes to the onchain hash. */
  verified: z.boolean(),
  /** When the facility confirmed it acted on a critical finding. */
  acknowledgedAt: date.nullable().default(null),
  acknowledgedBy: z.string().nullable().default(null),
});
export type StoredReport = z.infer<typeof storedReportSchema>;

export const acknowledgementSchema = z.object({
  acknowledgedAt: date,
  acknowledgedBy: z.string(),
});

/** A critical finding the facility has not acknowledged yet. */
export const criticalAlertSchema = z.object({
  caseId: z.string(),
  modality: z.number().int(),
  urgency: z.enum(URGENCIES),
  reportedAt: date,
});
export type CriticalAlert = z.infer<typeof criticalAlertSchema>;

/** Whether new records are approved as soon as they register (the testnet demo). */
export const onboardingInfoSchema = z.object({ autoApprove: z.boolean() });

export const onboardingResultSchema = z.object({ status: recordStatus });

export const chainHistoryEventSchema = z.object({
  source: z.literal("chain"),
  kind: z.string(),
  time: z.string(),
  txHash: z.string(),
});

export const agentHistoryActionSchema = z.object({
  source: z.literal("agent"),
  agent: z.string(),
  decision: z.string(),
  reason: z.string(),
  time: z.string(),
  txHash: z.string().nullable(),
});

export const caseHistoryItemSchema = z.discriminatedUnion("source", [
  chainHistoryEventSchema,
  agentHistoryActionSchema,
]);

export const caseHistorySchema = z.object({
  caseId: z.string(),
  events: z.array(caseHistoryItemSchema),
});

export type CaseHistoryItem = z.infer<typeof caseHistoryItemSchema>;
export type CaseHistory = z.infer<typeof caseHistorySchema>;
