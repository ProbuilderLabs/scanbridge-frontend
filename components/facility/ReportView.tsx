"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import type { StoredReport } from "@/lib/api/schemas";
import { formatDayTime } from "@/lib/format";
import { reportHash } from "@/lib/report/model";

type Check = "checking" | "match" | "mismatch";

/**
 * The reader's report as the facility sees it. The browser hashes the text
 * itself and compares it with the hash on the contract, so a report changed
 * after signing is flagged even if the API says otherwise.
 */
export function ReportView({
  stored,
  onchainHash,
  signedBy,
}: {
  stored: StoredReport;
  onchainHash: string | null;
  signedBy: string;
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
        <p
          role="alert"
          className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 font-semibold text-red-900"
        >
          Critical finding. Act on this report now and tell the doctor in charge of the patient.
        </p>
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
      <p className="text-sm text-slate-600">
        Signed by {signedBy} on {formatDayTime(new Date(report.signedAt))}.
      </p>
    </article>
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
