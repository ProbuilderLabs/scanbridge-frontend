"use client";

import { useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import { cx } from "@/lib/cx";
import {
  blankFindings,
  type Draft,
  problems,
  REPORT_LIMITS,
  templateFor,
} from "@/lib/report/model";

export interface SignState {
  busy: boolean;
  /** What is happening while busy, e.g. "Confirm in your wallet". */
  label?: string;
  error?: string | null;
}

const timeOf = (date: Date) =>
  date.toLocaleTimeString(undefined, { hour: "2-digit", minute: "2-digit" });

/** The structured report for one case. Controlled: the screen keeps the draft. */
export function ReportEditor({
  modality,
  draft,
  onChange,
  savedAt,
  onSign,
  sign,
  locked = false,
}: {
  modality: number;
  draft: Draft;
  onChange: (draft: Draft) => void;
  savedAt: Date | null;
  onSign: () => void;
  sign: SignState;
  locked?: boolean;
}) {
  const template = templateFor(modality);
  const [tried, setTried] = useState(false);
  const issues = problems(draft);
  const blank = blankFindings(draft);
  const disabled = locked || sign.busy;
  const criticalId = useId();

  const set = (patch: Partial<Draft>) => onChange({ ...draft, ...patch });
  const submit = () => {
    setTried(true);
    if (issues.length === 0) onSign();
  };

  return (
    <form
      aria-label="Report"
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <Field
        label="Technique"
        value={draft.technique}
        placeholder={template.technique}
        limit={REPORT_LIMITS.technique}
        rows={2}
        disabled={disabled}
        onChange={(technique) => set({ technique })}
      />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-2 text-sm font-semibold tracking-wide text-slate-400 uppercase">
          Findings
        </legend>
        {template.findings.map((label) => (
          <Field
            key={label}
            label={label}
            value={draft.findings[label] ?? ""}
            limit={REPORT_LIMITS.finding}
            rows={2}
            disabled={disabled}
            onChange={(text) => set({ findings: { ...draft.findings, [label]: text } })}
          />
        ))}
      </fieldset>

      <Field
        label="Impression"
        value={draft.impression}
        placeholder="The answer to the facility's question, and what to do next"
        limit={REPORT_LIMITS.impression}
        rows={4}
        disabled={disabled}
        required
        onChange={(impression) => set({ impression })}
      />

      <div
        className={cx(
          "flex items-start gap-3 rounded-lg border px-4 py-3",
          draft.critical ? "border-red-500 bg-red-950/60" : "border-night-line bg-night",
        )}
      >
        <input
          id={criticalId}
          type="checkbox"
          checked={draft.critical}
          disabled={disabled}
          onChange={(e) => set({ critical: e.target.checked })}
          className="mt-1 size-5 accent-red-500"
        />
        <label htmlFor={criticalId} className="text-slate-200">
          <span className="font-semibold">Critical finding</span>
          <span className="block text-sm text-slate-400">
            The facility is alerted at once when the report lands, and must acknowledge it.
          </span>
        </label>
      </div>

      {tried && issues.length > 0 && (
        <ul role="alert" className="list-inside list-disc text-sm text-amber-300">
          {issues.map((issue) => (
            <li key={issue}>{issue}</li>
          ))}
        </ul>
      )}
      {!locked && blank.length > 0 && blank.length < template.findings.length && (
        <p className="text-sm text-slate-400">
          Left blank, and left out of the report: {blank.join(", ")}.
        </p>
      )}
      {sign.error && (
        <p role="alert" className="text-sm text-red-300">
          {sign.error}
        </p>
      )}

      {!locked && (
        <div className="flex flex-wrap items-center gap-4">
          <Button type="submit" variant="bright" busy={sign.busy}>
            {sign.busy ? (sign.label ?? "Signing") : "Sign and submit"}
          </Button>
          <p role="status" className="text-sm text-slate-500">
            {savedAt ? `Draft saved on this device at ${timeOf(savedAt)}` : ""}
          </p>
        </div>
      )}
    </form>
  );
}

function Field({
  label,
  value,
  onChange,
  limit,
  rows,
  disabled,
  placeholder,
  required,
}: {
  label: string;
  value: string;
  onChange: (value: string) => void;
  limit: number;
  rows: number;
  disabled: boolean;
  placeholder?: string;
  required?: boolean;
}) {
  const id = useId();
  const count = value.trim().length;
  const near = count > limit * 0.8;
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-medium text-slate-200">
        {label}
        {required && <span className="text-slate-500"> (required)</span>}
      </label>
      <textarea
        id={id}
        value={value}
        rows={rows}
        disabled={disabled}
        placeholder={placeholder}
        aria-required={required || undefined}
        aria-describedby={near ? `${id}-count` : undefined}
        onChange={(e) => onChange(e.target.value)}
        className="rounded-lg border border-night-line bg-night px-3 py-2 text-slate-50 placeholder:text-slate-600 focus:border-teal-400 focus:outline-none disabled:opacity-70"
      />
      {near && (
        <p
          id={`${id}-count`}
          className={cx("text-xs", count > limit ? "text-amber-300" : "text-slate-500")}
        >
          {count} of {limit} characters
        </p>
      )}
    </div>
  );
}
