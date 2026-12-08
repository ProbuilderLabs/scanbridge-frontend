// What the viewer draws: one frame of values, already rescaled to modality
// units for DICOM, or 0 to 255 per channel for photos of films and strips.
// Window and level map those values to grey using the linear function from
// DICOM PS3.3 C.11.2.1.2, so X-rays look the way the modality intended.

export interface Window {
  center: number;
  width: number;
}

export interface Raster {
  width: number;
  height: number;
  channels: 1 | 3;
  /** width × height × channels values, row by row. Photos stay 8 bit. */
  data: Float32Array | Uint8Array;
  /** Smallest and largest value, for a fallback window and drag speed. */
  range: { min: number; max: number };
  /** The window the file asks for, if any. */
  window: Window | null;
  /** MONOCHROME1 data shows white for low values. */
  inverted: boolean;
  /** Millimetres per pixel stored in the file. Photos have none. */
  spacing?: Spacing | null;
}

export interface Spacing {
  /** Across a row (between columns) and down a column (between rows). */
  x: number;
  y: number;
  /** "detector": measured at the detector, so larger than the patient by the magnification. */
  source: "patient" | "detector";
}

export interface View {
  window: Window;
  invert: boolean;
}

const PHOTO_WINDOW: Window = { center: 128, width: 256 };

export function rangeOf(data: Float32Array | Uint8Array): { min: number; max: number } {
  let min = Number.POSITIVE_INFINITY;
  let max = Number.NEGATIVE_INFINITY;
  for (const v of data) {
    if (v < min) min = v;
    if (v > max) max = v;
  }
  return data.length ? { min, max } : { min: 0, max: 0 };
}

/** The window to open with: the file's own, else the full range of values. */
export function defaultWindow(raster: Raster): Window {
  if (raster.window && raster.window.width >= 1) return raster.window;
  const { min, max } = raster.range;
  return { center: (min + max) / 2 + 0.5, width: Math.max(1, max - min + 1) };
}

export function defaultView(raster: Raster): View {
  return { window: defaultWindow(raster), invert: raster.inverted };
}

/**
 * Dragging right widens the window (less contrast), dragging down raises the
 * level (darker). One full drag across the image covers the whole range.
 */
export function dragWindow(
  start: Window,
  dx: number,
  dy: number,
  span: number,
  range: { min: number; max: number },
): Window {
  const step = Math.max(1, range.max - range.min) / Math.max(1, span);
  return { center: start.center + dy * step, width: Math.max(1, start.width + dx * step) };
}

/** Fills `out` (RGBA, width × height × 4) with the frame seen through `view`. */
export function render(raster: Raster, view: View, out: Uint8ClampedArray): void {
  const { center, width } = view.window;
  const pixels = raster.width * raster.height;
  if (out.length < pixels * 4) throw new RangeError("output buffer is too small");

  const low = center - 0.5 - (width - 1) / 2;
  const scale = width > 1 ? 255 / (width - 1) : Number.POSITIVE_INFINITY;
  const threshold = center - 0.5;
  const grey = (v: number) => {
    const g = width > 1 ? (v - low) * scale : v > threshold ? 255 : 0;
    const clamped = Math.min(255, Math.max(0, g));
    return view.invert ? 255 - clamped : clamped;
  };

  const { data, channels } = raster;
  for (let p = 0, o = 0; p < pixels; p++, o += 4) {
    if (channels === 1) {
      const g = grey(data[p] as number);
      out[o] = g;
      out[o + 1] = g;
      out[o + 2] = g;
    } else {
      out[o] = grey(data[p * 3] as number);
      out[o + 1] = grey(data[p * 3 + 1] as number);
      out[o + 2] = grey(data[p * 3 + 2] as number);
    }
    out[o + 3] = 255;
  }
}

/** A decoded photo (canvas ImageData) as a raster with an identity window. */
export function fromRgba(image: {
  width: number;
  height: number;
  data: Uint8ClampedArray;
}): Raster {
  const pixels = image.width * image.height;
  const data = new Uint8Array(pixels * 3);
  for (let p = 0; p < pixels; p++) {
    data[p * 3] = image.data[p * 4] as number;
    data[p * 3 + 1] = image.data[p * 4 + 1] as number;
    data[p * 3 + 2] = image.data[p * 4 + 2] as number;
  }
  return {
    width: image.width,
    height: image.height,
    channels: 3,
    data,
    range: { min: 0, max: 255 },
    window: PHOTO_WINDOW,
    inverted: false,
  };
}
