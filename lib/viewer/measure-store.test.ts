import { beforeEach, describe, expect, it } from "vitest";
import type { Measurement } from "./measure";
import {
  clearCaseMeasures,
  loadMeasures,
  MEASURE_TTL_MS,
  measureKey,
  pruneMeasures,
  saveMeasures,
} from "./measure-store";

const length: Measurement = {
  id: "a",
  kind: "length",
  name: "Length 1",
  points: [
    { x: 1, y: 2 },
    { x: 30, y: 40 },
  ],
};
const calibration = { mmPerPixel: 0.25, speed: 25, gain: 10 };

beforeEach(() => localStorage.clear());

describe("measure store", () => {
  it("keeps measurements and the scale per reader, case and file", () => {
    const key = measureKey("GREADER", "7", 0);
    expect(saveMeasures(key, { measurements: [length], calibration })).toBe(true);
    expect(loadMeasures(key)).toEqual({ measurements: [length], calibration });
    expect(loadMeasures(measureKey("GREADER", "7", 1))).toEqual({
      measurements: [],
      calibration: null,
    });
    expect(loadMeasures(measureKey("GOTHER", "7", 0)).measurements).toEqual([]);
  });

  it("removes the entry once nothing is left in it", () => {
    const key = measureKey("GREADER", "7", 0);
    saveMeasures(key, { measurements: [length], calibration: null });
    saveMeasures(key, { measurements: [], calibration: null });
    expect(localStorage.getItem(key)).toBeNull();
  });

  it("ignores entries it cannot read", () => {
    const key = measureKey("GREADER", "7", 0);
    localStorage.setItem(key, "{not json");
    expect(loadMeasures(key).measurements).toEqual([]);
    localStorage.setItem(key, JSON.stringify({ measurements: [{ id: 1 }], savedAt: 1 }));
    expect(loadMeasures(key).measurements).toEqual([]);
  });

  it("clears a whole case and prunes old entries", () => {
    saveMeasures(measureKey("GREADER", "7", 0), { measurements: [length], calibration: null }, 0);
    saveMeasures(measureKey("GREADER", "7", 1), { measurements: [length], calibration: null }, 0);
    saveMeasures(measureKey("GREADER", "70", 0), { measurements: [length], calibration: null }, 0);
    clearCaseMeasures("GREADER", "7");
    expect(localStorage.length).toBe(1);

    localStorage.setItem("scanbridge.measure.broken", "x");
    localStorage.setItem("scanbridge.draft.keep", "x");
    expect(pruneMeasures(MEASURE_TTL_MS - 1)).toBe(1);
    expect(pruneMeasures(MEASURE_TTL_MS + 1)).toBe(1);
    expect(localStorage.getItem("scanbridge.draft.keep")).toBe("x");
  });
});
