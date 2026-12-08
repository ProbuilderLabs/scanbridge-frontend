import { describe, expect, it } from "vitest";
import {
  angleDegrees,
  appendText,
  calibrate,
  caliperKind,
  ECG_DEFAULTS,
  type Measurement,
  nextName,
  readout,
  reportLine,
  type Scale,
  scaleFor,
  snapCaliper,
} from "./measure";

const square: Scale = { x: 0.5, y: 0.5, source: "patient" };
const m = (kind: Measurement["kind"], points: number[][], name = "Length 1"): Measurement => ({
  id: "1",
  kind,
  name,
  points: points.map(([x = 0, y = 0]) => ({ x, y })),
});

describe("scaleFor", () => {
  it("prefers the reader's scale to the file's", () => {
    const spacing = { x: 0.2, y: 0.3, source: "detector" as const };
    expect(scaleFor(spacing, null)).toEqual(spacing);
    expect(scaleFor(spacing, { mmPerPixel: 0.25, speed: 25, gain: 10 })).toEqual({
      x: 0.25,
      y: 0.25,
      source: "calibrated",
    });
    expect(scaleFor(undefined, null)).toBeNull();
  });
});

describe("readout", () => {
  it("gives lengths in mm, using each axis's spacing", () => {
    expect(
      readout(
        m("length", [
          [0, 0],
          [30, 40],
        ]),
        square,
      ),
    ).toBe("25.0 mm");
    expect(
      readout(
        m("length", [
          [0, 0],
          [10, 10],
        ]),
        { x: 0.3, y: 0.4, source: "patient" },
      ),
    ).toBe("5.0 mm");
  });

  it("falls back to pixels without a scale", () => {
    expect(
      readout(
        m("length", [
          [0, 0],
          [30, 40],
        ]),
        null,
      ),
    ).toBe("50 px");
    expect(
      readout(
        m("interval", [
          [0, 0],
          [80, 3],
        ]),
        null,
      ),
    ).toBe("80 px");
  });

  it("reads angles in whole degrees, either way round", () => {
    expect(
      readout(
        m("angle", [
          [10, 0],
          [0, 0],
          [0, 10],
        ]),
        null,
      ),
    ).toBe("90°");
    expect(
      readout(
        m("angle", [
          [0, 10],
          [0, 0],
          [10, 10],
        ]),
        square,
      ),
    ).toBe("45°");
    expect(
      readout(
        m("angle", [
          [10, 0],
          [0, 0],
        ]),
        null,
      ),
    ).toBe("");
  });

  it("corrects angles for pixels that are not square", () => {
    // 45 degrees on screen, but each pixel is twice as tall as it is wide.
    expect(
      angleDegrees(
        { x: 10, y: 0 },
        { x: 0, y: 0 },
        { x: 10, y: 10 },
        { x: 1, y: 2, source: "patient" },
      ),
    ).toBeCloseTo(63.43, 1);
  });

  it("turns ECG calipers into ms with a heart rate, and mV", () => {
    // 1 large box is 5 mm: at 0.25 mm per pixel, 80 pixels is 20 mm, 800 ms at 25 mm/s.
    const ecg: Scale = { x: 0.25, y: 0.25, source: "calibrated" };
    expect(
      readout(
        m("interval", [
          [100, 50],
          [180, 50],
        ]),
        ecg,
      ),
    ).toBe("800 ms · 75 bpm");
    expect(
      readout(
        m("interval", [
          [100, 50],
          [180, 50],
        ]),
        ecg,
        { speed: 50, gain: 10 },
      ),
    ).toBe("400 ms · 150 bpm");
    expect(
      readout(
        m("height", [
          [0, 100],
          [0, 92],
        ]),
        ecg,
        ECG_DEFAULTS,
      ),
    ).toBe("0.20 mV");
    expect(
      readout(
        m("interval", [
          [5, 5],
          [5, 5],
        ]),
        ecg,
      ),
    ).toBe("0 ms");
  });
});

describe("calipers", () => {
  it("snap to the axis the drag mostly went along", () => {
    const a = { x: 10, y: 10 };
    expect(caliperKind(a, { x: 50, y: 20 })).toBe("interval");
    expect(snapCaliper(a, { x: 50, y: 20 })).toEqual({ x: 50, y: 10 });
    expect(caliperKind(a, { x: 12, y: -30 })).toBe("height");
    expect(snapCaliper(a, { x: 12, y: -30 })).toEqual({ x: 10, y: -30 });
  });
});

describe("calibrate", () => {
  it("divides the known length by the line drawn", () => {
    expect(calibrate({ x: 0, y: 0 }, { x: 100, y: 0 }, 25)).toBe(0.25);
    expect(calibrate({ x: 0, y: 0 }, { x: 2, y: 2 }, 25)).toBeNull();
    expect(calibrate({ x: 0, y: 0 }, { x: 100, y: 0 }, 0)).toBeNull();
    expect(calibrate({ x: 0, y: 0 }, { x: 100, y: 0 }, Number.NaN)).toBeNull();
  });
});

describe("report text", () => {
  it("names the measurement and the image, and flags detector spacing", () => {
    const line = m(
      "length",
      [
        [0, 0],
        [30, 40],
      ],
      "Effusion depth",
    );
    expect(reportLine(line, square, ECG_DEFAULTS, 2)).toBe("Effusion depth: 25.0 mm (image 2)");
    expect(
      reportLine({ ...line, name: " " }, { ...square, source: "detector" }, ECG_DEFAULTS, 1),
    ).toBe("Length: 25.0 mm (image 1, at the detector)");
  });

  it("numbers new measurements per kind without reusing a name", () => {
    const list = [
      m("length", [], "Length 1"),
      m("angle", [], "Angle 1"),
      m("length", [], "Length 3"),
    ];
    expect(nextName("length", list)).toBe("Length 4");
    expect(nextName("angle", list)).toBe("Angle 2");
    expect(nextName("height", [])).toBe("Height 1");
  });

  it("adds to what the reader already wrote", () => {
    expect(appendText("", "Length 1: 25.0 mm (image 1)")).toBe("Length 1: 25.0 mm (image 1)");
    expect(appendText("Large effusion", "A")).toBe("Large effusion. A");
    expect(appendText("Large effusion. ", "A")).toBe("Large effusion. A");
  });
});
