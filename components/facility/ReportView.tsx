"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Hash } from "@/components/ui/Hash";
import type { StoredReport } from "@/lib/api/schemas";
import { formatDayTime, shortAddress } from "@/lib/format";
import { reportHash } from "@/lib/report/model";

type Check = "checking" | "match" | "mismatch";

export interface AcknowledgeState {
  busy: boolean;
  error?: string | null;
}

/**
 * The reader's report as the facility sees it. The browser hashes the text
 * itself and compares it with the hash on the contract, so a report changed
 * after signing is flagged even if the API says otherwise.
 */
export function ReportView({
  stored,
  onchainHash,
  signedBy,
  onAcknowledge,
  acknowledging = { busy: false },
}: {
  stored: StoredReport;
  onchainHash: string | null;
  signedBy: string;
  /** Omit to show the report without the acknowledge button. */
  onAcknowledge?: () => void;
  acknowledging?: AcknowledgeState;
}) {
  const [check, setCheck] = useState<Check>("checking");
  const { report } = stored;

  useEffect(() => {
    let live = true;
    reportHash(report).then(
      (hash) => live && setCheck(onchainHash && hash === onchainHash ? "match" : "mismatch"),
      () => live && setCheck("mismatch"),
    );
    return () => {
      live = false;
    };
  }, [report, onchainHash]);

  return (
    <article aria-label="Report" className="flex flex-col gap-5">
      {report.critical && (
        <CriticalBanner
          acknowledgedAt={stored.acknowledgedAt}
          acknowledgedBy={stored.acknowledgedBy}
          onAcknowledge={onAcknowledge}
          state={acknowledging}
        />
      )}

      {check === "match" ? (
        <p className="rounded-lg bg-green-50 px-4 py-3 text-sm text-green-900">
          Matches the fingerprint the reader signed on the contract.
        </p>
      ) : check === "mismatch" ? (
        <p role="alert" className="rounded-lg bg-amber-50 px-4 py-3 text-sm text-amber-900">
          This text does not match the fingerprint on the contract. Do not act on it; contact
          ScanBridge support with the case number.
        </p>
      ) : (
        <p className="text-sm text-slate-600">Checking the report against the contract…</p>
      )}

      {report.technique && (
        <Section title="Technique">
          <p>{report.technique}</p>
        </Section>
      )}
      {report.findings.length > 0 && (
        <Section title="Findings">
          <dl className="grid gap-x-6 gap-y-2 sm:grid-cols-[180px_1fr]">
            {report.findings.map((f) => (
              <div key={f.label} className="contents">
                <dt className="font-medium text-slate-900">{f.label}</dt>
                <dd className="whitespace-pre-line text-slate-700">{f.text}</dd>
              </div>
            ))}
          </dl>
        </Section>
      )}
      <Section title="Impression">
        <p className="whitespace-pre-line text-lg text-slate-900">{report.impression}</p>
      </Section>
      <div className="flex flex-wrap items-center justify-between gap-2 text-sm text-slate-600">
        <p>
          Signed by {signedBy} on {formatDayTime(new Date(report.signedAt))}.
        </p>
        {onchainHash && (
          <Hash value={onchainHash} kind="report" copyLabel="Copy report fingerprint" />
        )}
      </div>
    </article>
  );
}

function CriticalBanner({
  acknowledgedAt,
  acknowledgedBy,
  onAcknowledge,
  state,
}: {
  acknowledgedAt: Date | null;
  acknowledgedBy: string | null;
  onAcknowledge?: () => void;
  state: AcknowledgeState;
}) {
  if (acknowledgedAt) {
    return (
      <p className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-900">
        <span className="font-semibold">Critical finding.</span> Acknowledged{" "}
        {formatDayTime(acknowledgedAt)}
        {acknowledgedBy ? ` by ${shortAddress(acknowledgedBy)}` : ""}.
      </p>
    );
  }
  return (
    <div role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-4 text-red-900">
      <p className="font-semibold">
        Critical finding. Act on this report now and tell the doctor in charge of the patient.
      </p>
      {onAcknowledge && (
        <>
          <p className="mt-1 text-sm">
            Acknowledge once you have acted, so the reader and ScanBridge know it was seen.
          </p>
          <Button variant="danger" className="mt-3" busy={state.busy} onClick={onAcknowledge}>
            {state.busy ? "Recording" : "I have acted on this"}
          </Button>
          {state.error && <p className="mt-2 text-sm">{state.error}</p>}
        </>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section>
      <h3 className="text-sm font-semibold tracking-wide text-slate-500 uppercase">{title}</h3>
      <div className="mt-1.5 text-slate-800">{children}</div>
    </section>
  );
}

/** Placeholder while the sealed report loads, or a retry if it failed. */
export function ReportPending({ failed, onRetry }: { failed: boolean; onRetry: () => void }) {
  if (!failed) {
    return (
      <p role="status" className="text-slate-600">
        Opening the report…
      </p>
    );
  }
  return (
    <div>
      <p className="text-slate-700">We could not open the report text.</p>
      <Button variant="secondary" className="mt-3" onClick={onRetry}>
        Try again
      </Button>
    </div>
  );
}
