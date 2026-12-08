import { describe, expect, it } from "vitest";
import { actualPercent, FIT, fitScale, MAX_ZOOM, panBy, placement, zoomAt } from "./viewport";

const image = { width: 2000, height: 1000 };
const box = { width: 1000, height: 1000 };

describe("viewport", () => {
  it("fits the long side and centres the image", () => {
    expect(fitScale(image, box)).toBe(0.5);
    expect(placement(FIT, image, box)).toEqual({
      scale: 0.5,
      width: 1000,
      height: 500,
      left: 0,
      top: 250,
    });
    expect(fitScale({ width: 0, height: 0 }, box)).toBe(1);
  });

  it("keeps the point under the cursor still while zooming", () => {
    const at = { x: 200, y: -100 };
    const before = placement(FIT, image, box);
    const view = zoomAt(FIT, 2, at);
    const after = placement(view, image, box);
    // The image point under the cursor, in image pixels, before and after.
    const under = (p: typeof before) => ({
      x: (box.width / 2 + at.x - p.left) / p.scale,
      y: (box.height / 2 + at.y - p.top) / p.scale,
    });
    expect(under(after)).toEqual(under(before));
    expect(view.zoom).toBe(2);
  });

  it("zooms on the centre by default and stops at the limits", () => {
    expect(zoomAt(FIT, 3)).toEqual({ zoom: 3, x: 0, y: 0 });
    expect(zoomAt(FIT, 1000).zoom).toBe(MAX_ZOOM);
    expect(zoomAt(FIT, 0.001).zoom).toBe(0.5);
  });

  it("pans in screen pixels and reports zoom against real pixels", () => {
    expect(panBy(FIT, 10, -5)).toEqual({ zoom: 1, x: 10, y: -5 });
    expect(actualPercent(FIT, image, box)).toBe(50);
    expect(actualPercent(zoomAt(FIT, 2), image, box)).toBe(100);
  });
});
