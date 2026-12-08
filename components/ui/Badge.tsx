import type { ReactNode } from "react";
import { cx } from "@/lib/cx";
import { type CaseStatus, FACILITY_STATUS_LABEL, URGENCY_LABEL, type Urgency } from "@/lib/domain";

type Tone = "neutral" | "teal" | "blue" | "amber" | "red" | "green";

const TONES: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-700",
  teal: "bg-teal-100 text-teal-900",
  blue: "bg-blue-100 text-blue-800",
  amber: "bg-amber-100 text-amber-800",
  red: "bg-red-100 text-red-800",
  green: "bg-green-100 text-green-800",
};

export function Badge({ tone = "neutral", children }: { tone?: Tone; children: ReactNode }) {
  return (
    <span
      className={cx(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-bold tracking-wide",
        TONES[tone],
      )}
    >
      {children}
    </span>
  );
}

// STAT is amber and Urgent blue, so they differ in lightness as well as hue.
// Red is kept for critical findings only.
const URGENCY_TONE: Record<Urgency, Tone> = { Routine: "neutral", Urgent: "blue", Stat: "amber" };

const URGENCY_DARK: Record<Urgency, string> = {
  Routine: "bg-slate-800 text-slate-300",
  Urgent: "bg-blue-900 text-blue-200",
  Stat: "bg-amber-900 text-amber-200",
};

export function UrgencyBadge({ urgency, dark = false }: { urgency: Urgency; dark?: boolean }) {
  if (dark) {
    return (
      <span
        className={cx(
          "inline-flex items-center rounded-full px-2.5 py-0.5 text-[13px] font-bold tracking-wide",
          URGENCY_DARK[urgency],
        )}
      >
        {URGENCY_LABEL[urgency]}
      </span>
    );
  }
  return <Badge tone={URGENCY_TONE[urgency]}>{URGENCY_LABEL[urgency]}</Badge>;
}

const STATUS_DOT: Record<CaseStatus, string> = {
  Open: "bg-slate-400",
  Claimed: "bg-blue-600",
  Reported: "bg-amber-600",
  Disputed: "bg-red-600",
  Paid: "bg-green-600",
  Refunded: "bg-slate-500",
  Split: "bg-slate-500",
};

export function StatusLabel({ status }: { status: CaseStatus }) {
  return (
    <span className="inline-flex items-center gap-2">
      <span aria-hidden="true" className={cx("size-2 rounded-full", STATUS_DOT[status])} />
      {FACILITY_STATUS_LABEL[status]}
    </span>
  );
}
