// A small DICOM Part 10 reader shared by the deidentifier and the viewer.
// It walks explicit and implicit VR little endian data sets, including
// nested sequences, and hands each element to a visitor. Values are not
// copied: the visitor gets offsets into the caller's bytes.

export const tag = (group: number, element: number) => ((group << 16) | element) >>> 0;

export const TRANSFER_SYNTAX = tag(0x0002, 0x0010);
export const PIXEL_DATA = tag(0x7fe0, 0x0010);
const ITEM = tag(0xfffe, 0xe000);
const ITEM_END = tag(0xfffe, 0xe00d);
const SEQUENCE_END = tag(0xfffe, 0xe0dd);
export const UNDEFINED_LENGTH = 0xffffffff;

export const IMPLICIT_LITTLE = "1.2.840.10008.1.2";
export const EXPLICIT_LITTLE = "1.2.840.10008.1.2.1";
const EXPLICIT_BIG = "1.2.840.10008.1.2.2";
const DEFLATED = "1.2.840.10008.1.2.1.99";

/** VRs with a 4 byte length in explicit VR encoding. */
const LONG_VRS = new Set([
  "OB",
  "OD",
  "OF",
  "OL",
  "OV",
  "OW",
  "SQ",
  "SV",
  "UC",
  "UN",
  "UR",
  "UT",
  "UV",
]);

export class DicomError extends Error {
  override name = "DicomError";
}

export interface DicomElement {
  tag: number;
  group: number;
  /** Null in implicit VR data. */
  vr: string | null;
  /** Offset of the value in the file. */
  offset: number;
  /** Value length; UNDEFINED_LENGTH for encapsulated pixel data. */
  length: number;
  /** 0 at the top level, more inside sequences. */
  depth: number;
}

export interface DicomFile {
  bytes: Uint8Array;
  view: DataView;
  syntax: string;
  text(offset: number, length: number): string;
}

export function isPart10(bytes: Uint8Array): boolean {
  return bytes.length >= 132 && String.fromCharCode(...bytes.subarray(128, 132)) === "DICM";
}

/**
 * Walks every element, calling `visit` for each. Stops after the pixel data,
 * which is always last. Throws DicomError for files it cannot read safely.
 */
export function walkDicom(
  bytes: Uint8Array,
  visit: (e: DicomElement, file: DicomFile) => void,
): DicomFile {
  if (!isPart10(bytes)) throw new DicomError("not a DICOM Part 10 file");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const file: DicomFile = {
    bytes,
    view,
    syntax: "",
    text: (from, length) =>
      String.fromCharCode(...bytes.subarray(from, from + length)).replace(/[\0 ]+$/, ""),
  };

  const walk = (offset: number, end: number, explicit: boolean, depth: number): number => {
    let i = offset;
    while (i + 8 <= end) {
      const group = view.getUint16(i, true);
      const t = tag(group, view.getUint16(i + 2, true));
      if (t === ITEM_END || t === SEQUENCE_END) return i + 8;

      let vr: string | null = null;
      let length: number;
      let header: number;
      if (explicit && group !== 0xfffe) {
        vr = String.fromCharCode(bytes[i + 4] as number, bytes[i + 5] as number);
        if (LONG_VRS.has(vr)) {
          length = view.getUint32(i + 8, true);
          header = 12;
        } else {
          length = view.getUint16(i + 6, true);
          header = 8;
        }
      } else {
        length = view.getUint32(i + 4, true);
        header = 8;
      }
      const value = i + header;

      if (t === PIXEL_DATA) {
        if (length !== UNDEFINED_LENGTH && value + length > bytes.length)
          throw new DicomError("the file is cut short");
        visit({ tag: t, group, vr, offset: value, length, depth }, file);
        return end;
      }
      if (vr === "SQ" || (length === UNDEFINED_LENGTH && t !== ITEM)) {
        i = sequence(value, length, explicit, depth + 1);
        continue;
      }
      if (length === UNDEFINED_LENGTH)
        throw new DicomError("unexpected item with undefined length");
      if (value + length > bytes.length) throw new DicomError("the file is cut short");

      if (t === TRANSFER_SYNTAX) file.syntax = file.text(value, length);
      visit({ tag: t, group, vr, offset: value, length, depth }, file);
      i = value + length;
      if (group === 0x0002 && (i >= end || view.getUint16(i, true) !== 0x0002)) return i;
    }
    return i;
  };

  const sequence = (offset: number, length: number, explicit: boolean, depth: number): number => {
    const end = length === UNDEFINED_LENGTH ? bytes.length : offset + length;
    let i = offset;
    while (i + 8 <= end) {
      const t = tag(view.getUint16(i, true), view.getUint16(i + 2, true));
      const itemLength = view.getUint32(i + 4, true);
      if (t === SEQUENCE_END) return i + 8;
      if (t !== ITEM) throw new DicomError("broken sequence");
      if (itemLength === UNDEFINED_LENGTH) {
        i = walk(i + 8, bytes.length, explicit, depth);
      } else {
        walk(i + 8, i + 8 + itemLength, explicit, depth);
        i += 8 + itemLength;
      }
    }
    return end;
  };

  // File meta information is always explicit VR little endian.
  const afterMeta = walk(132, bytes.length, true, 0);
  if (file.syntax === EXPLICIT_BIG) throw new DicomError("big endian DICOM is not supported");
  if (file.syntax === DEFLATED) throw new DicomError("deflated DICOM is not supported");
  walk(afterMeta, bytes.length, file.syntax !== IMPLICIT_LITTLE, 0);
  return file;
}
