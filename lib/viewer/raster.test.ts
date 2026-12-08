import { describe, expect, it } from "vitest";
import {
  defaultView,
  defaultWindow,
  dragWindow,
  fromRgba,
  type Raster,
  rangeOf,
  render,
} from "./raster";

function grey(values: number[], window: Raster["window"] = null, inverted = false): Raster {
  const data = Float32Array.from(values);
  return {
    width: values.length,
    height: 1,
    channels: 1,
    data,
    range: rangeOf(data),
    window,
    inverted,
  };
}

const reds = (raster: Raster, view = defaultView(raster)) => {
  const out = new Uint8ClampedArray(raster.width * raster.height * 4);
  render(raster, view, out);
  return [...out].filter((_, i) => i % 4 === 0);
};

describe("render", () => {
  it("follows the DICOM linear window: black below, white above, mid grey at the level", () => {
    const raster = grey([-1000, 39.5, 40, 1000], { center: 40, width: 400 });
    expect(reds(raster)).toEqual([0, 128, 128, 255]);
  });

  it("writes grey to every channel and an opaque alpha", () => {
    const raster = grey([99.5], { center: 100, width: 50 });
    const out = new Uint8ClampedArray(4);
    render(raster, defaultView(raster), out);
    expect([...out]).toEqual([128, 128, 128, 255]);
  });

  it("thresholds at the level when the width is one", () => {
    const raster = grey([10, 11], { center: 11, width: 1 });
    expect(reds(raster)).toEqual([0, 255]);
  });

  it("inverts MONOCHROME1 by default and on request", () => {
    const raster = grey([0, 255], { center: 128, width: 256 }, true);
    expect(reds(raster)).toEqual([255, 0]);
    expect(reds(raster, { window: { center: 128, width: 256 }, invert: false })).toEqual([0, 255]);
  });

  it("refuses a buffer that is too small", () => {
    expect(() => render(grey([1, 2]), defaultView(grey([1, 2])), new Uint8ClampedArray(4))).toThrow(
      RangeError,
    );
  });
});

describe("windows", () => {
  it("falls back to the full range when the file has no window", () => {
    expect(defaultWindow(grey([0, 4095]))).toEqual({ center: 2048, width: 4096 });
    expect(defaultWindow(grey([7, 7]))).toEqual({ center: 7.5, width: 1 });
    expect(reds(grey([0, 4095]))).toEqual([0, 255]);
  });

  it("uses the full range when the file's window is unusable", () => {
    expect(defaultWindow(grey([0, 255], { center: 10, width: 0 }))).toEqual({
      center: 128,
      width: 256,
    });
  });

  it("drags width sideways and level up and down, scaled to the range", () => {
    const start = { center: 2000, width: 1000 };
    const range = { min: 0, max: 4000 };
    expect(dragWindow(start, 100, -50, 400, range)).toEqual({ center: 1500, width: 2000 });
    expect(dragWindow(start, -400, 0, 400, range).width).toBe(1);
  });
});

describe("fromRgba", () => {
  it("keeps colour and shows a photo unchanged with its default window", () => {
    const raster = fromRgba({
      width: 2,
      height: 1,
      data: new Uint8ClampedArray([10, 20, 30, 255, 250, 128, 0, 255]),
    });
    const out = new Uint8ClampedArray(8);
    render(raster, defaultView(raster), out);
    expect([...out]).toEqual([10, 20, 30, 255, 250, 128, 0, 255]);
  });
});
