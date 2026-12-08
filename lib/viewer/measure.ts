// Measurements on one image. Points are in image pixels, so they stay put
// through zoom and pan. Millimetres come from the file's pixel spacing or
// from a scale the reader sets by drawing across a known length, which is
// the only way to measure a phone photo of a film or an ECG strip.

import type { Spacing } from "./raster";

export interface Point {
  x: number;
  y: number;
}

/** "interval" and "height" are ECG calipers: time across, voltage up and down. */
export type MeasureKind = "length" | "angle" | "interval" | "height";

export interface Measurement {
  id: string;
  kind: MeasureKind;
  /** Two points, or three for an angle with the corner in the middle. */
  points: Point[];
  name: string;
}

/** A scale the reader set, plus the ECG paper settings it was set with. */
export interface Calibration {
  mmPerPixel: number;
  /** Paper speed, mm/s. */
  speed: number;
  /** Gain, mm/mV. */
  gain: number;
}

/** Millimetres per image pixel across (x) and down (y). */
export interface Scale {
  x: number;
  y: number;
  source: Spacing["source"] | "calibrated";
}

export const ECG_DEFAULTS = { speed: 25, gain: 10 } as const;
export const PAPER_SPEEDS = [25, 50] as const;
export const GAINS = [5, 10, 20] as const;

export const KIND_NAME: Record<MeasureKind, string> = {
  length: "Length",
  angle: "Angle",
  interval: "Interval",
  height: "Height",
};

/** The reader's own scale wins over the file's. */
export function scaleFor(
  spacing: Spacing | null | undefined,
  calibration: Calibration | null,
): Scale | null {
  if (calibration)
    return { x: calibration.mmPerPixel, y: calibration.mmPerPixel, source: "calibrated" };
  return spacing ? { ...spacing } : null;
}

export const pixelDistance = (a: Point, b: Point) => Math.hypot(b.x - a.x, b.y - a.y);

export function lengthMm(a: Point, b: Point, scale: Scale): number {
  return Math.hypot((b.x - a.x) * scale.x, (b.y - a.y) * scale.y);
}

/** The angle at `corner`, 0 to 180 degrees, in real space when the pixels are not square. */
export function angleDegrees(a: Point, corner: Point, b: Point, scale?: Scale | null): number {
  const sx = scale?.x ?? 1;
  const sy = scale?.y ?? 1;
  const ux = (a.x - corner.x) * sx;
  const uy = (a.y - corner.y) * sy;
  const vx = (b.x - corner.x) * sx;
  const vy = (b.y - corner.y) * sy;
  if ((!ux && !uy) || (!vx && !vy)) return 0;
  return Math.abs((Math.atan2(ux * vy - uy * vx, ux * vx + uy * vy) * 180) / Math.PI);
}

/** Calipers measure along one axis: whichever way the drag mostly went. */
export function caliperKind(a: Point, b: Point): "interval" | "height" {
  return Math.abs(b.x - a.x) >= Math.abs(b.y - a.y) ? "interval" : "height";
}

/** Moves `b` onto the caliper's axis through `a`. */
export function snapCaliper(a: Point, b: Point): Point {
  return caliperKind(a, b) === "interval" ? { x: b.x, y: a.y } : { x: a.x, y: b.y };
}

export function intervalMs(a: Point, b: Point, scale: Scale, speed: number): number {
  return ((Math.abs(b.x - a.x) * scale.x) / speed) * 1000;
}

export function heightMv(a: Point, b: Point, scale: Scale, gain: number): number {
  return (Math.abs(b.y - a.y) * scale.y) / gain;
}

/** Millimetres per pixel from a line drawn across a known length, or null for a line too short to trust. */
export function calibrate(a: Point, b: Point, knownMm: number): number | null {
  const pixels = pixelDistance(a, b);
  if (pixels < 5 || !(knownMm > 0)) return null;
  return knownMm / pixels;
}

const fixed = (n: number, digits: number) => n.toFixed(digits);

/** What the measurement reads, in mm, degrees, ms or mV, or pixels without a scale. */
export function readout(
  m: Measurement,
  scale: Scale | null,
  ecg: { speed: number; gain: number } = ECG_DEFAULTS,
): string {
  const [a, b, c] = m.points;
  if (!a || !b) return "";
  if (m.kind === "angle") return c ? `${Math.round(angleDegrees(a, b, c, scale))}°` : "";
  if (!scale) {
    const px =
      m.kind === "interval"
        ? Math.abs(b.x - a.x)
        : m.kind === "height"
          ? Math.abs(b.y - a.y)
          : pixelDistance(a, b);
    return `${Math.round(px)} px`;
  }
  if (m.kind === "interval") {
    const ms = intervalMs(a, b, scale, ecg.speed);
    return ms > 0 ? `${Math.round(ms)} ms · ${Math.round(60000 / ms)} bpm` : "0 ms";
  }
  if (m.kind === "height") return `${fixed(heightMv(a, b, scale, ecg.gain), 2)} mV`;
  return `${fixed(lengthMm(a, b, scale), 1)} mm`;
}

/** One line for the report, such as "Length 1: 61.8 mm (image 2)". */
export function reportLine(
  m: Measurement,
  scale: Scale | null,
  ecg: { speed: number; gain: number },
  image: number,
): string {
  const where = scale?.source === "detector" && m.kind === "length" ? ", at the detector" : "";
  return `${m.name.trim() || KIND_NAME[m.kind]}: ${readout(m, scale, ecg)} (image ${image}${where})`;
}

/** "Length 3" when Length 1 and 2 exist. */
export function nextName(kind: MeasureKind, existing: readonly Measurement[]): string {
  const base = KIND_NAME[kind];
  const used = new Set(existing.map((m) => m.name));
  let n = existing.filter((m) => m.kind === kind).length + 1;
  while (used.has(`${base} ${n}`)) n++;
  return `${base} ${n}`;
}

/** Adds a finding line, keeping what the reader already wrote. */
export function appendText(existing: string, line: string): string {
  const text = existing.trimEnd();
  if (!text) return line;
  return `${text}${/[.;:]$/.test(text) ? " " : ". "}${line}`;
}
