import { describe, expect, it, vi } from "vitest";
import {
  cleanImage,
  hasMetadata,
  isUsefulRect,
  normalizeRect,
  type Painter,
  type Rect,
  toPixels,
} from "./image";

describe("boxes", () => {
  it("normalizes a box dragged backwards and keeps it inside the image", () => {
    const near = (r: Rect, want: Rect) => {
      for (const key of ["x", "y", "w", "h"] as const) expect(r[key]).toBeCloseTo(want[key], 9);
    };
    near(normalizeRect(0.6, 0.5, 0.2, 0.1), { x: 0.2, y: 0.1, w: 0.4, h: 0.4 });
    near(normalizeRect(-0.2, 0.9, 0.3, 1.4), { x: 0, y: 0.9, w: 0.3, h: 0.1 });
  });

  it("ignores stray clicks", () => {
    expect(isUsefulRect({ x: 0.1, y: 0.1, w: 0.005, h: 0.3 })).toBe(false);
    expect(isUsefulRect({ x: 0.1, y: 0.1, w: 0.05, h: 0.05 })).toBe(true);
  });

  it("rounds outward to whole pixels", () => {
    expect(toPixels({ x: 0.101, y: 0.25, w: 0.2, h: 0.5 }, 1000, 101)).toEqual({
      x: 101,
      y: 25,
      w: 200,
      h: 51,
    });
  });
});

describe("hasMetadata", () => {
  it("finds an Exif block in a JPEG", () => {
    const exif = new Uint8Array([0xff, 0xd8, 0xff, 0xe1, 0x00, 0x04, 0, 0, 0xff, 0xda]);
    const plain = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0, 0, 0xff, 0xda]);
    expect(hasMetadata(exif)).toBe(true);
    expect(hasMetadata(plain)).toBe(false);
  });

  it("finds a text chunk in a PNG", () => {
    const chunk = (type: string, data = new Uint8Array()) => {
      const out = new Uint8Array(12 + data.length);
      new DataView(out.buffer).setUint32(0, data.length);
      out.set(new TextEncoder().encode(type), 4);
      out.set(data, 8);
      return out;
    };
    const png = (...chunks: Uint8Array[]) => {
      const sig = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
      return new Uint8Array([...sig, ...chunks.flatMap((c) => [...c])]);
    };
    expect(
      hasMetadata(
        png(chunk("IHDR", new Uint8Array(13)), chunk("tEXt", new Uint8Array(4)), chunk("IEND")),
      ),
    ).toBe(true);
    expect(hasMetadata(png(chunk("IHDR", new Uint8Array(13)), chunk("IEND")))).toBe(false);
  });
});

describe("cleanImage", () => {
  it("redraws the picture, paints each box black and keeps the format", async () => {
    const context = { drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: "" };
    const encode = vi.fn(async (type: string) => new Blob(["x"], { type }));
    const painter: Painter = {
      decode: async () => ({ width: 200, height: 100, source: {} as CanvasImageSource }),
      canvas: () => ({ context, encode }),
    };
    const out = await cleanImage(
      new Blob(["in"]),
      "jpeg",
      [{ x: 0.5, y: 0, w: 0.5, h: 0.2 }],
      painter,
    );
    expect(context.drawImage).toHaveBeenCalledWith({}, 0, 0);
    expect(context.fillStyle).toBe("#000");
    expect(context.fillRect).toHaveBeenCalledWith(100, 0, 100, 20);
    expect(encode).toHaveBeenCalledWith("image/jpeg", 0.92);
    expect(out.type).toBe("image/jpeg");

    await cleanImage(new Blob(["in"]), "png", [], painter);
    expect(encode).toHaveBeenLastCalledWith("image/png", 1);
  });
});
