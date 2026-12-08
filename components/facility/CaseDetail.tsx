"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { StatusLabel, UrgencyBadge } from "@/components/ui/Badge";
import { Card } from "@/components/ui/Card";
import type { CaseDetail as Detail, Reader } from "@/lib/api/schemas";
import { caseHolder, modalityLabel, nextDeadline } from "@/lib/cases";
import { cx } from "@/lib/cx";
import { DEFAULT_FEE_BPS } from "@/lib/domain";
import {
  formatDayTime,
  formatRemaining,
  formatUsdc,
  readerShare,
  shortAddress,
} from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export interface CaseDetailProps {
  detail: Detail;
  reader: Reader | null;
  now: Date;
  /** The report text, once its hash is onchain and the API has opened it. */
  report?: ReactNode;
}

/** One case as its facility sees it: where it stands, the money and the record. */
export function CaseDetail({ detail, reader, now, report }: CaseDetailProps) {
  const { t } = useI18n();
  const c = detail.case;
  const readerName = reader?.displayName ?? null;
  return (
    <div className="mx-auto max-w-[1100px]">
      <title>{`Case #${c.id} · ScanBridge`}</title>
      <Link href="/facility" className="text-sm font-semibold text-teal-700 hover:underline">
        {t("facility.caseDetail.allCases")}
      </Link>
      <div className="mt-4 flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="font-mono text-sm text-slate-600">
            {t("facility.caseDetail.opened", { id: c.id, when: formatDayTime(c.openedAt) })}
          </p>
          <h1 className="mt-1 text-3xl font-bold text-slate-900">{modalityLabel(c.modality)}</h1>
        </div>
        <div className="flex items-center gap-3">
          <UrgencyBadge urgency={c.urgency} />
          <span className="font-medium text-slate-900">
            <StatusLabel status={c.status} />
          </span>
        </div>
      </div>

      <div className="mt-6 flex flex-wrap gap-6">
        <div className="min-w-0 flex-[999_1_480px]">
          <Progress detail={detail} readerName={readerName} now={now} report={report} />
        </div>
        <aside className="flex flex-[1_1_360px] flex-col gap-6">
          <Money detail={detail} now={now} />
          <Timeline detail={detail} readerName={readerName} />
        </aside>
      </div>
    </div>
  );
}

function Progress({
  detail,
  readerName,
  now,
  report,
}: {
  detail: Detail;
  readerName: string | null;
  now: Date;
  report?: ReactNode;
}) {
  const { t } = useI18n();
  const c = detail.case;
  const deadline = nextDeadline(c, now);
  const live = detail.offers.filter((o) => o.until > now);

  if (c.status === "Open") {
    return (
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-slate-900">
          {t("facility.caseDetail.waitingTitle")}
        </h2>
        <p className="mt-1 text-slate-600">{t("facility.caseDetail.waitingBody")}</p>
        <Countdown deadline={deadline} />
        <h3 className="mt-6 text-sm font-semibold text-slate-900">
          {t("facility.caseDetail.offeredTo")}
        </h3>
        {live.length === 0 ? (
          <p className="mt-1 text-sm text-slate-600">{t("facility.caseDetail.noShortlisted")}</p>
        ) : (
          <ul className="mt-2 divide-y divide-slate-100 rounded-lg border border-slate-200">
            {live.map((o) => (
              <li key={o.reader} className="flex justify-between gap-4 px-4 py-3 text-sm">
                <span className="font-mono">{shortAddress(o.reader)}</span>
                <span className="text-slate-600">
                  {t("facility.caseDetail.offerEndsIn", {
                    remaining: formatRemaining(o.until.getTime() - now.getTime()),
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Card>
    );
  }

  if (c.status === "Claimed") {
    return (
      <Card className="p-6">
        <h2 className="text-lg font-semibold text-slate-900">
          {t("facility.caseDetail.beingReadBy", { reader: caseHolder(c, readerName) })}
        </h2>
        <p className="mt-1 text-slate-600">{t("facility.caseDetail.beingReadBody")}</p>
        <Countdown deadline={deadline} />
      </Card>
    );
  }

  return (
    <Card className="p-6">
      <h2 className="text-lg font-semibold text-slate-900">
        {t("facility.caseDetail.reportTitle")}
      </h2>
      {report && c.reportHash ? (
        <div className="mt-4">{report}</div>
      ) : (
        <p className="mt-1 text-slate-600">
          {c.reportHash
            ? t("facility.caseDetail.signedBy", {
                reader: caseHolder({ ...c, status: "Claimed" }, readerName),
              })
            : t("facility.caseDetail.noReport")}
        </p>
      )}
      {c.reportHash && (
        <p className="mt-5 text-xs text-slate-500">
          {t("facility.caseDetail.fingerprint")}{" "}
          <span className="font-mono break-all text-slate-700">{c.reportHash}</span>
        </p>
      )}
      {c.status === "Disputed" && (
        <p className="mt-4 rounded-lg bg-red-50 px-4 py-3 text-sm text-red-900">
          {t("facility.caseDetail.disputedNotice")}
        </p>
      )}
    </Card>
  );
}

function Countdown({ deadline }: { deadline: ReturnType<typeof nextDeadline> }) {
  return (
    <p className="mt-4">
      <span
        className={cx(
          "font-mono text-2xl font-medium",
          deadline.soon ? "text-amber-700" : "text-slate-900",
        )}
      >
        {deadline.main}
      </span>
      <span className="ml-2 text-sm text-slate-600">{deadline.note}</span>
    </p>
  );
}

function Money({ detail, now }: { detail: Detail; now: Date }) {
  const c = detail.case;
  const price = BigInt(c.price);
  const share = readerShare(price, DEFAULT_FEE_BPS);

  if (c.readerAmount !== null || c.facilityRefund !== null) {
    return (
      <Card className="p-6">
        <h2 className="font-semibold text-slate-900">Settlement</h2>
        <Rows>
          <Row label="Price" value={formatUsdc(price)} />
          <Row label="To the reader" value={formatUsdc(c.readerAmount ?? "0")} />
          <Row label="Back to you" value={formatUsdc(c.facilityRefund ?? "0")} />
          <Row label="Network fee" value={formatUsdc(c.fee ?? "0")} />
        </Rows>
      </Card>
    );
  }

  const deadline = nextDeadline(c, now);
  return (
    <Card className="p-6">
      <h2 className="font-semibold text-slate-900">
        {c.status === "Reported" ? "Your decision" : "In escrow"}
      </h2>
      {c.status === "Reported" && (
        <p className="mt-1 text-sm text-slate-600">
          If you do nothing, the reader is paid when the review window ends
          {deadline.main === "Passed" ? (
            ""
          ) : (
            <>
              {" "}
              in <strong className="text-slate-900">{deadline.main}</strong>
            </>
          )}
          .
        </p>
      )}
      <Rows>
        <Row label="Held on the contract" value={formatUsdc(price)} />
        <Row label="To the reader" value={formatUsdc(share)} />
        <Row label={`Network fee (${DEFAULT_FEE_BPS / 100}%)`} value={formatUsdc(price - share)} />
      </Rows>
    </Card>
  );
}

function Rows({ children }: { children: ReactNode }) {
  return <dl className="mt-4 space-y-2 text-sm">{children}</dl>;
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-600">{label}</dt>
      <dd className="font-mono text-slate-900">{value} USDC</dd>
    </div>
  );
}

const SETTLED: Record<string, string> = {
  Paid: "Paid to the reader",
  Refunded: "Refunded to you",
  Split: "Split by the arbiter",
};

function Timeline({ detail, readerName }: { detail: Detail; readerName: string | null }) {
  const c = detail.case;
  const steps: { label: string; when?: Date }[] = [
    { label: `Opened, ${formatUsdc(c.price)} USDC in escrow`, when: c.openedAt },
  ];
  if (c.readerAddress)
    steps.push({ label: `Claimed by ${readerName ?? shortAddress(c.readerAddress)}` });
  if (c.reportHash) steps.push({ label: "Report submitted" });
  if (c.status === "Disputed") steps.push({ label: "Disputed" });
  const settled = SETTLED[c.status];
  if (settled) steps.push({ label: settled, ...(c.settledAt ? { when: c.settledAt } : {}) });

  return (
    <Card className="p-6">
      <h2 className="font-semibold text-slate-900">On the contract</h2>
      <ol className="mt-4 space-y-3 border-l-2 border-slate-200 pl-4 text-sm">
        {steps.map((s) => (
          <li key={s.label} className="flex justify-between gap-4">
            <span className="text-slate-800">{s.label}</span>
            {s.when && (
              <span className="shrink-0 font-mono text-slate-600">{formatDayTime(s.when)}</span>
            )}
          </li>
        ))}
      </ol>
    </Card>
  );
}
