import { UrgencyBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import type { MyOffer } from "@/lib/api/schemas";
import { modalityLabel } from "@/lib/cases";
import { formatWindow } from "@/lib/chain/tiers";
import { cx } from "@/lib/cx";
import { DEFAULT_FEE_BPS } from "@/lib/domain";
import { formatRemaining, formatUsdc, readerShare } from "@/lib/format";

export interface ClaimState {
  busy: boolean;
  /** What is happening, shown on the button while busy. */
  label?: string;
  error?: string;
}

const URGENT_BORDER = {
  Stat: "border-amber-600",
  Urgent: "border-blue-700",
  Routine: "border-night-line",
} as const;

/** One offer, with everything a reader needs to decide whether to claim it. */
export function OfferCard({
  offer,
  now,
  state,
  disabled,
  onClaim,
}: {
  offer: MyOffer;
  now: Date;
  state?: ClaimState;
  disabled: boolean;
  onClaim(): void;
}) {
  const left = offer.until.getTime() - now.getTime();
  const earn = readerShare(BigInt(offer.price), DEFAULT_FEE_BPS);
  const study = [modalityLabel(offer.modality), offer.brief?.region].filter(Boolean).join(", ");
  return (
    <article
      aria-labelledby={`offer-${offer.caseId}`}
      className={cx(
        "flex flex-wrap items-center gap-6 rounded-xl border bg-night-raised p-5",
        URGENT_BORDER[offer.urgency],
      )}
    >
      <div className="min-w-0 flex-[999_1_320px]">
        <div className="flex items-center gap-3">
          <UrgencyBadge urgency={offer.urgency} dark />
          <span className="font-mono text-sm text-slate-400">
            #{offer.caseId} · {offer.jurisdiction}
          </span>
        </div>
        <h3 id={`offer-${offer.caseId}`} className="mt-2 text-lg font-semibold text-slate-50">
          {study}
        </h3>
        <p className="mt-1 text-slate-300">
          {offer.brief?.question ?? "No clinical question was given."}
        </p>
      </div>
      <dl className="flex flex-[1_1_300px] flex-wrap gap-x-8 gap-y-3 text-sm">
        <div>
          <dt className="text-slate-400">You earn</dt>
          <dd className="font-mono text-lg text-slate-50">{formatUsdc(earn)}</dd>
        </div>
        <div>
          <dt className="text-slate-400">Offer ends</dt>
          <dd
            className={cx(
              "font-mono text-lg",
              left < 5 * 60_000 ? "text-amber-300" : "text-slate-50",
            )}
          >
            {left > 0 ? formatRemaining(left) : "Ended"}
          </dd>
        </div>
        <div>
          <dt className="text-slate-400">Report within</dt>
          <dd className="font-mono text-lg text-slate-50">
            {offer.reportWindow ? formatWindow(offer.reportWindow) : "–"}
          </dd>
        </div>
      </dl>
      <div className="flex-[1_1_140px]">
        <Button
          variant="bright"
          size="lg"
          className="w-full"
          busy={state?.busy}
          disabled={disabled || left <= 0}
          onClick={onClaim}
          aria-label={state?.busy ? (state.label ?? "Claiming") : `Claim case ${offer.caseId}`}
          aria-describedby={state?.error ? `offer-${offer.caseId}-error` : undefined}
        >
          {state?.busy ? (state.label ?? "Claiming") : "Claim"}
        </Button>
        {state?.error && (
          <p id={`offer-${offer.caseId}-error`} role="alert" className="mt-2 text-sm text-red-300">
            {state.error}
          </p>
        )}
      </div>
    </article>
  );
}
