import { z } from "zod";
import type { Calibration, Measurement } from "./measure";

// Measurements and the reader's scale live on this device per reader, case
// and file, like report drafts, and expire with them. Only the lines a
// reader adds to the report ever leave the device.

const PREFIX = "scanbridge.measure.";
export const MEASURE_TTL_MS = 14 * 24 * 3600 * 1000;

const point = z.object({ x: z.number(), y: z.number() });
const storedSchema = z.object({
  measurements: z.array(
    z.object({
      id: z.string(),
      kind: z.enum(["length", "angle", "interval", "height"]),
      points: z.array(point).min(2).max(3),
      name: z.string(),
    }),
  ),
  calibration: z
    .object({
      mmPerPixel: z.number().positive(),
      speed: z.number().positive(),
      gain: z.number().positive(),
    })
    .nullable(),
  savedAt: z.number(),
});

export interface StoredMeasures {
  measurements: Measurement[];
  calibration: Calibration | null;
}

const caseKey = (reader: string, caseId: string) => `${PREFIX}${reader}.${caseId}.`;
export const measureKey = (reader: string, caseId: string, file: number) =>
  `${caseKey(reader, caseId)}${file}`;

export function saveMeasures(
  key: string,
  value: StoredMeasures,
  now = Date.now(),
  storage: Storage = localStorage,
): boolean {
  try {
    if (!value.measurements.length && !value.calibration) storage.removeItem(key);
    else storage.setItem(key, JSON.stringify({ ...value, savedAt: now }));
    return true;
  } catch {
    return false;
  }
}

export function loadMeasures(key: string, storage: Storage = localStorage): StoredMeasures {
  try {
    const raw = storage.getItem(key);
    const parsed = storedSchema.safeParse(raw ? JSON.parse(raw) : null);
    if (parsed.success)
      return { measurements: parsed.data.measurements, calibration: parsed.data.calibration };
  } catch {
    // Blocked or broken storage: start empty.
  }
  return { measurements: [], calibration: null };
}

/** Drops every file's measurements for a case, once its report is signed. */
export function clearCaseMeasures(reader: string, caseId: string, storage: Storage = localStorage) {
  removeWhere((key) => key.startsWith(caseKey(reader, caseId)), storage);
}

/** Removes measurements older than the time to live, and any that cannot be read. */
export function pruneMeasures(now = Date.now(), storage: Storage = localStorage): number {
  return removeWhere((key) => {
    if (!key.startsWith(PREFIX)) return false;
    try {
      const parsed = storedSchema.safeParse(JSON.parse(storage.getItem(key) ?? "null"));
      return !parsed.success || now - parsed.data.savedAt > MEASURE_TTL_MS;
    } catch {
      return true;
    }
  }, storage);
}

function removeWhere(test: (key: string) => boolean, storage: Storage): number {
  try {
    const doomed: string[] = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && test(key)) doomed.push(key);
    }
    for (const key of doomed) storage.removeItem(key);
    return doomed.length;
  } catch {
    return 0;
  }
}
