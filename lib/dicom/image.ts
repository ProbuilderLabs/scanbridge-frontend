import { type Raster, rangeOf, type Spacing } from "@/lib/viewer/raster";
import { DicomError, type DicomFile, PIXEL_DATA, tag, UNDEFINED_LENGTH, walkDicom } from "./parse";

const IMAGER_SPACING = tag(0x0018, 0x1164);
const SAMPLES = tag(0x0028, 0x0002);
const PHOTOMETRIC = tag(0x0028, 0x0004);
const PLANAR = tag(0x0028, 0x0006);
const FRAMES = tag(0x0028, 0x0008);
const PIXEL_SPACING = tag(0x0028, 0x0030);
const ROWS = tag(0x0028, 0x0010);
const COLUMNS = tag(0x0028, 0x0011);
const BITS_ALLOCATED = tag(0x0028, 0x0100);
const BITS_STORED = tag(0x0028, 0x0101);
const PIXEL_REPRESENTATION = tag(0x0028, 0x0103);
const WINDOW_CENTER = tag(0x0028, 0x1050);
const WINDOW_WIDTH = tag(0x0028, 0x1051);
const INTERCEPT = tag(0x0028, 0x1052);
const SLOPE = tag(0x0028, 0x1053);

const NUMBERS = new Set([
  SAMPLES,
  PLANAR,
  ROWS,
  COLUMNS,
  BITS_ALLOCATED,
  BITS_STORED,
  PIXEL_REPRESENTATION,
]);
const TEXT = new Set([
  PHOTOMETRIC,
  FRAMES,
  PIXEL_SPACING,
  IMAGER_SPACING,
  WINDOW_CENTER,
  WINDOW_WIDTH,
  INTERCEPT,
  SLOPE,
]);

/** Pixel data in JPEG, JPEG 2000 or RLE: shown by download, not drawn here. */
export class CompressedImage extends DicomError {
  override name = "CompressedImage";
}

export interface DicomImage extends Raster {
  /** Frames in the file; the viewer shows the first. */
  frames: number;
}

/** First value of a decimal or integer string such as "40\\400". */
const firstNumber = (text: string | undefined) => {
  const n = Number.parseFloat(text?.split("\\")[0] ?? "");
  return Number.isFinite(n) ? n : null;
};

/** Pixel Spacing is "row\\column": the gap between rows (y), then between columns (x). */
function spacingOf(text: string | undefined, source: Spacing["source"]): Spacing | null {
  const [y = 0, x = 0] = (text ?? "").split("\\").map((v) => Number.parseFloat(v));
  if (!(y > 0 && x > 0 && y < 100 && x < 100)) return null;
  return { x, y, source };
}

/** Reads the first frame of an uncompressed little endian DICOM image. */
export function readImage(bytes: Uint8Array): DicomImage {
  const numbers = new Map<number, number>();
  const text = new Map<number, string>();
  let pixels: { offset: number; length: number } | null = null;

  const file = walkDicom(bytes, (e, f) => {
    // Icon images inside sequences carry their own rows and pixels.
    if (e.depth > 0) return;
    if (e.tag === PIXEL_DATA) pixels = { offset: e.offset, length: e.length };
    else if (NUMBERS.has(e.tag) && e.length >= 2)
      numbers.set(e.tag, f.view.getUint16(e.offset, true));
    else if (TEXT.has(e.tag)) text.set(e.tag, f.text(e.offset, e.length).trim());
  });

  const found = pixels as { offset: number; length: number } | null;
  if (!found) throw new DicomError("the file has no image");
  if (found.length === UNDEFINED_LENGTH)
    throw new CompressedImage(`compressed pixel data (${file.syntax}) cannot be drawn here`);

  const rows = numbers.get(ROWS) ?? 0;
  const columns = numbers.get(COLUMNS) ?? 0;
  const samples = numbers.get(SAMPLES) ?? 1;
  const bits = numbers.get(BITS_ALLOCATED) ?? 0;
  const photometric = text.get(PHOTOMETRIC) ?? (samples === 3 ? "RGB" : "MONOCHROME2");
  if (!rows || !columns) throw new DicomError("the image has no size");
  if (bits !== 8 && bits !== 16) throw new DicomError(`${bits} bit pixels are not supported`);

  const count = rows * columns;
  const needed = count * samples * (bits / 8);
  if (found.length < needed) throw new DicomError("the pixel data is cut short");

  const common = {
    width: columns,
    height: rows,
    frames: Math.max(1, firstNumber(text.get(FRAMES)) ?? 1),
    spacing:
      spacingOf(text.get(PIXEL_SPACING), "patient") ??
      spacingOf(text.get(IMAGER_SPACING), "detector"),
  };

  if (samples === 3 && photometric === "RGB" && bits === 8) {
    const data = rgb(file, found.offset, count, numbers.get(PLANAR) === 1);
    return {
      ...common,
      channels: 3,
      data,
      range: { min: 0, max: 255 },
      window: { center: 128, width: 256 },
      inverted: false,
    };
  }
  if (samples !== 1 || (photometric !== "MONOCHROME1" && photometric !== "MONOCHROME2"))
    throw new DicomError(`${photometric} images are not supported`);

  const data = grey(file, found.offset, count, {
    bits,
    stored: Math.min(bits, numbers.get(BITS_STORED) ?? bits),
    signed: numbers.get(PIXEL_REPRESENTATION) === 1,
    slope: firstNumber(text.get(SLOPE)) ?? 1,
    intercept: firstNumber(text.get(INTERCEPT)) ?? 0,
  });
  const center = firstNumber(text.get(WINDOW_CENTER));
  const width = firstNumber(text.get(WINDOW_WIDTH));
  return {
    ...common,
    channels: 1,
    data,
    range: rangeOf(data),
    window: center !== null && width !== null ? { center, width } : null,
    inverted: photometric === "MONOCHROME1",
  };
}

function grey(
  file: DicomFile,
  offset: number,
  count: number,
  p: { bits: number; stored: number; signed: boolean; slope: number; intercept: number },
): Float32Array {
  const out = new Float32Array(count);
  const mask = p.stored === 32 ? 0xffffffff : (1 << p.stored) - 1;
  const sign = 1 << (p.stored - 1);
  for (let i = 0; i < count; i++) {
    const raw =
      p.bits === 16 ? file.view.getUint16(offset + i * 2, true) : file.view.getUint8(offset + i);
    let value = raw & mask;
    if (p.signed && value & sign) value -= mask + 1;
    out[i] = value * p.slope + p.intercept;
  }
  return out;
}

function rgb(file: DicomFile, offset: number, count: number, planar: boolean): Float32Array {
  const out = new Float32Array(count * 3);
  const b = file.bytes;
  for (let i = 0; i < count; i++) {
    for (let c = 0; c < 3; c++) {
      out[i * 3 + c] = b[offset + (planar ? c * count + i : i * 3 + c)] as number;
    }
  }
  return out;
}
