// Photos of films and ECG strips carry metadata (camera, time, sometimes GPS)
// and can show a name on a sticker. Drawing the picture onto a canvas and
// encoding it again drops every metadata block, and the facility's black boxes
// are painted into the pixels, so nothing under them survives.

/** A box in fractions of the image (0 to 1), so it does not depend on display size. */
export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

const clamp01 = (n: number) => Math.min(1, Math.max(0, n));

/** A box dragged in any direction, kept inside the image. */
export function normalizeRect(x1: number, y1: number, x2: number, y2: number): Rect {
  const left = clamp01(Math.min(x1, x2));
  const top = clamp01(Math.min(y1, y2));
  return {
    x: left,
    y: top,
    w: clamp01(Math.max(x1, x2)) - left,
    h: clamp01(Math.max(y1, y2)) - top,
  };
}

/** Boxes too small to cover anything are most likely a stray click. */
export function isUsefulRect(r: Rect): boolean {
  return r.w >= 0.01 && r.h >= 0.01;
}

/** Box in pixels, rounded outward so the edge of a letter is never left showing. */
export function toPixels(r: Rect, width: number, height: number) {
  // The tolerance stops float noise (0.301 * 1000 = 301.00000000000006) adding a pixel.
  const down = (n: number) => Math.floor(n + 1e-9);
  const up = (n: number) => Math.ceil(n - 1e-9);
  const x = down(r.x * width);
  const y = down(r.y * height);
  return { x, y, w: up((r.x + r.w) * width) - x, h: up((r.y + r.h) * height) - y };
}

/** True when a JPEG carries an Exif or XMP block, or a PNG a text or Exif chunk. */
export function hasMetadata(bytes: Uint8Array): boolean {
  if (bytes[0] === 0xff && bytes[1] === 0xd8) {
    let i = 2;
    while (i + 4 <= bytes.length && bytes[i] === 0xff) {
      const marker = bytes[i + 1] as number;
      const length = ((bytes[i + 2] as number) << 8) | (bytes[i + 3] as number);
      if (marker === 0xe1) return true;
      if (marker === 0xda) return false;
      i += 2 + length;
    }
    return false;
  }
  if (bytes[0] === 0x89 && bytes[1] === 0x50) {
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    let i = 8;
    while (i + 8 <= bytes.length) {
      const length = view.getUint32(i);
      const type = String.fromCharCode(...bytes.subarray(i + 4, i + 8));
      if (type === "tEXt" || type === "iTXt" || type === "zTXt" || type === "eXIf") return true;
      if (type === "IEND") return false;
      i += 12 + length;
    }
  }
  return false;
}

export interface Painter {
  /** Decodes the image, honouring its orientation. */
  decode(file: Blob): Promise<{ width: number; height: number; source: CanvasImageSource }>;
  canvas(
    width: number,
    height: number,
  ): {
    context: Pick<CanvasRenderingContext2D, "drawImage" | "fillRect" | "fillStyle">;
    encode(type: string, quality: number): Promise<Blob>;
  };
}

export const browserPainter: Painter = {
  async decode(file) {
    const bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
    return { width: bitmap.width, height: bitmap.height, source: bitmap };
  },
  canvas(width, height) {
    const canvas = new OffscreenCanvas(width, height);
    const context = canvas.getContext("2d");
    if (!context) throw new Error("this browser cannot draw images");
    return { context, encode: (type, quality) => canvas.convertToBlob({ type, quality }) };
  },
};

/**
 * The image drawn again with the boxes painted black and no metadata.
 * JPEG stays JPEG (photos would balloon as PNG); PNG stays lossless.
 */
export async function cleanImage(
  file: Blob,
  kind: "jpeg" | "png",
  boxes: readonly Rect[],
  painter: Painter = browserPainter,
): Promise<Blob> {
  const image = await painter.decode(file);
  const { context, encode } = painter.canvas(image.width, image.height);
  context.drawImage(image.source, 0, 0);
  context.fillStyle = "#000";
  for (const box of boxes) {
    const p = toPixels(box, image.width, image.height);
    context.fillRect(p.x, p.y, p.w, p.h);
  }
  return kind === "jpeg" ? encode("image/jpeg", 0.92) : encode("image/png", 1);
}
