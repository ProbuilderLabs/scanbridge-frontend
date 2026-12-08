"use client";

import { type FormEvent, useId, useState } from "react";
import { Button } from "@/components/ui/Button";
import {
  type Calibration,
  ECG_DEFAULTS,
  GAINS,
  type Measurement,
  PAPER_SPEEDS,
  readout,
  reportLine,
  type Scale,
} from "@/lib/viewer/measure";
import type { Spacing } from "@/lib/viewer/raster";

export type MeasureTool = "length" | "angle" | "calipers" | "calibrate";

export const TOOL_HINT: Record<MeasureTool, string> = {
  length: "Drag from point to point. Esc cancels.",
  angle: "Click three points, the corner second. Esc cancels.",
  calipers: "Drag across a beat for time, or up and down for voltage.",
  calibrate: "Draw across something of known length.",
};

export interface ReportTarget {
  /** Finding labels a line can go into. */
  targets: readonly string[];
  onAdd(target: string, text: string): void;
}

const mm = (n: number) => `${Number(n.toFixed(3))} mm`;

export function MeasurePanel({
  tool,
  measurements,
  scale,
  spacing,
  calibration,
  image,
  pendingScale,
  report,
  onRename,
  onDelete,
  onClear,
  onSaveScale,
  onCancelScale,
  onClearScale,
}: {
  tool: MeasureTool | null;
  measurements: readonly Measurement[];
  scale: Scale | null;
  spacing: Spacing | null | undefined;
  calibration: Calibration | null;
  /** Which image of the study this is, counting from 1. */
  image: number;
  /** A scale line has been drawn and waits for its length. */
  pendingScale: boolean;
  report?: ReportTarget;
  onRename(id: string, name: string): void;
  onDelete(id: string): void;
  onClear(): void;
  /** False when the line was too short to set a scale from. */
  onSaveScale(knownMm: number, speed: number, gain: number): boolean;
  onCancelScale(): void;
  onClearScale(): void;
}) {
  const [target, setTarget] = useState(report?.targets[0] ?? "");
  const [added, setAdded] = useState<string | null>(null);
  const ecg = calibration ?? ECG_DEFAULTS;
  const targetId = useId();
  const line = (m: Measurement) => reportLine(m, scale, ecg, image);

  const add = (text: string, what: string) => {
    if (!report || !target) return;
    report.onAdd(target, text);
    setAdded(`${what} added to ${target}.`);
  };

  return (
    <section
      aria-label="Measurements"
      className="flex max-h-60 flex-none flex-col gap-3 overflow-y-auto border-t border-night-line bg-night px-4 py-3 2xl:max-h-none 2xl:w-80 2xl:border-t-0 2xl:border-l"
    >
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="font-semibold text-slate-50">Measurements</h2>
        <span className="text-xs text-slate-400">Saved on this device</span>
      </div>
      {tool && <p className="text-sm text-teal-200">{TOOL_HINT[tool]}</p>}

      {pendingScale ? (
        <ScaleForm onSave={onSaveScale} onCancel={onCancelScale} />
      ) : (
        <ScaleCard
          scale={scale}
          spacing={spacing}
          calibration={calibration}
          onClear={onClearScale}
        />
      )}

      {measurements.length === 0 ? (
        <p className="text-sm text-slate-400">No measurements on this image yet.</p>
      ) : (
        <ul className="flex flex-col gap-2">
          {measurements.map((m) => (
            <li
              key={m.id}
              className="flex items-center gap-2 rounded-lg border border-night-line px-2.5 py-2"
            >
              <div className="flex min-w-0 flex-1 flex-col gap-0.5">
                <input
                  aria-label={`Name of ${m.name || "measurement"}`}
                  value={m.name}
                  onChange={(e) => onRename(m.id, e.target.value)}
                  maxLength={60}
                  className="min-h-8 w-full rounded border border-transparent bg-transparent px-1 text-sm text-slate-300 hover:border-night-line focus:border-teal-500 focus:outline-none"
                />
                <span className="px-1 font-mono text-slate-50">{readout(m, scale, ecg)}</span>
              </div>
              {report && (
                <button
                  type="button"
                  onClick={() => add(line(m), m.name || "Measurement")}
                  className="min-h-11 rounded-md border border-teal-900 px-2.5 text-sm font-semibold text-teal-300 hover:bg-night-hover"
                >
                  Add to report
                </button>
              )}
              <button
                type="button"
                aria-label={`Delete ${m.name || "measurement"}`}
                onClick={() => onDelete(m.id)}
                className="flex size-11 flex-none items-center justify-center rounded-md border border-night-line text-slate-400 hover:bg-night-hover hover:text-slate-100"
              >
                <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true">
                  <path
                    d="M3 4h10M6 4V2.5h4V4M4.5 4l.7 9h5.6l.7-9"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="1.4"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}

      {report && measurements.length > 0 && (
        <label htmlFor={targetId} className="flex items-center gap-2 text-sm text-slate-300">
          Add to
          <select
            id={targetId}
            value={target}
            onChange={(e) => setTarget(e.target.value)}
            className="min-h-10 flex-1 rounded-md border border-night-line bg-night-raised px-2 text-slate-100"
          >
            {report.targets.map((t) => (
              <option key={t}>{t}</option>
            ))}
          </select>
        </label>
      )}
      {added && (
        <p role="status" className="text-sm text-teal-200">
          {added}
        </p>
      )}

      {measurements.length > 0 && (
        <div className="mt-auto flex flex-wrap gap-2 pt-1">
          <button
            type="button"
            onClick={onClear}
            className="min-h-11 rounded-lg border border-slate-700 px-3 text-sm font-semibold text-slate-200 hover:bg-night-hover"
          >
            Clear all
          </button>
          {report && (
            <Button
              variant="bright"
              className="flex-1"
              onClick={() => add(measurements.map(line).join("; "), "All measurements")}
            >
              Add all to report
            </Button>
          )}
        </div>
      )}
      <p className="text-xs text-slate-500">
        Only lines you add to the report leave this device. The image is never changed.
      </p>
    </section>
  );
}

function ScaleCard({
  scale,
  spacing,
  calibration,
  onClear,
}: {
  scale: Scale | null;
  spacing: Spacing | null | undefined;
  calibration: Calibration | null;
  onClear(): void;
}) {
  let title: string;
  let detail: string;
  if (calibration) {
    title = `${mm(calibration.mmPerPixel)} per pixel, set by you`;
    detail = `ECG calipers use ${calibration.speed} mm/s and ${calibration.gain} mm/mV.`;
  } else if (scale) {
    const size = scale.x === scale.y ? mm(scale.x) : `${mm(scale.x)} by ${mm(scale.y)}`;
    title =
      scale.source === "detector"
        ? `${size} per pixel at the detector`
        : `${size} per pixel, from the file`;
    detail =
      scale.source === "detector"
        ? "Measured at the detector, so lengths read a little larger than in the patient. Set a scale for exact values."
        : "Read from the file's pixel spacing.";
  } else {
    title = "No scale yet";
    detail =
      "This image has no stored size, so lengths show in pixels. Use Set scale and draw across something of known length, such as five large ECG boxes (25 mm).";
  }
  return (
    <div className="rounded-lg border border-night-line px-3 py-2.5">
      <p className="text-xs font-bold tracking-wide text-slate-400">SCALE</p>
      <p className="mt-0.5 font-semibold text-slate-50">{title}</p>
      <p className="mt-0.5 text-sm text-slate-400">{detail}</p>
      {calibration && (
        <button
          type="button"
          onClick={onClear}
          className="mt-1 min-h-9 text-sm font-semibold text-teal-300 underline"
        >
          {spacing ? "Use the file's scale" : "Clear this scale"}
        </button>
      )}
    </div>
  );
}

function ScaleForm({
  onSave,
  onCancel,
}: {
  onSave(knownMm: number, speed: number, gain: number): boolean;
  onCancel(): void;
}) {
  const [known, setKnown] = useState("25");
  const [speed, setSpeed] = useState<number>(ECG_DEFAULTS.speed);
  const [gain, setGain] = useState<number>(ECG_DEFAULTS.gain);
  const [error, setError] = useState<string | null>(null);
  const id = useId();

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const value = Number.parseFloat(known);
    if (!(value > 0 && value <= 1000)) {
      setError("Enter the length in millimetres, more than 0.");
      return;
    }
    if (!onSave(value, speed, gain)) setError("That line is too short. Draw a longer one.");
  };

  const field = "min-h-10 rounded-md border border-slate-700 bg-night-raised px-2 text-slate-100";
  return (
    <form
      aria-label="Set the scale"
      onSubmit={submit}
      className="flex flex-col gap-2.5 rounded-lg border border-amber-700 px-3 py-3"
    >
      <p className="font-semibold text-slate-50">How long is that line?</p>
      <label
        htmlFor={`${id}-known`}
        className="grid grid-cols-[7rem_1fr] items-center gap-2 text-sm text-slate-300"
      >
        Known length (mm)
        <input
          id={`${id}-known`}
          inputMode="decimal"
          value={known}
          onChange={(e) => setKnown(e.target.value)}
          className={field}
        />
      </label>
      <label
        htmlFor={`${id}-speed`}
        className="grid grid-cols-[7rem_1fr] items-center gap-2 text-sm text-slate-300"
      >
        Paper speed
        <select
          id={`${id}-speed`}
          value={speed}
          onChange={(e) => setSpeed(Number(e.target.value))}
          className={field}
        >
          {PAPER_SPEEDS.map((s) => (
            <option key={s} value={s}>
              {s} mm/s
            </option>
          ))}
        </select>
      </label>
      <label
        htmlFor={`${id}-gain`}
        className="grid grid-cols-[7rem_1fr] items-center gap-2 text-sm text-slate-300"
      >
        Gain
        <select
          id={`${id}-gain`}
          value={gain}
          onChange={(e) => setGain(Number(e.target.value))}
          className={field}
        >
          {GAINS.map((g) => (
            <option key={g} value={g}>
              {g} mm/mV
            </option>
          ))}
        </select>
      </label>
      <p className="text-xs text-slate-400">Paper speed and gain only matter for ECG strips.</p>
      {error && (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <button
          type="button"
          onClick={onCancel}
          className="min-h-11 rounded-lg border border-slate-700 px-3 text-sm font-semibold text-slate-200 hover:bg-night-hover"
        >
          Cancel
        </button>
        <Button type="submit" variant="bright">
          Save scale
        </Button>
      </div>
    </form>
  );
}
