// Removes the patient's identity from a DICOM file in the browser, before it
// is uploaded. Values are overwritten in place with spaces (or zeros for
// binary data), so every length and offset stays the same and the file keeps
// opening in any viewer. Clinically useful fields such as sex, age and study
// date stay. Based on the DICOM PS3.15 basic confidentiality profile.

const tag = (group: number, element: number) => ((group << 16) | element) >>> 0;

/** Identifying attributes, with the words shown to the facility. */
export const IDENTIFYING = new Map<number, string>([
  [tag(0x0008, 0x0050), "Accession number"],
  [tag(0x0008, 0x0080), "Institution name"],
  [tag(0x0008, 0x0081), "Institution address"],
  [tag(0x0008, 0x0090), "Referring physician"],
  [tag(0x0008, 0x0092), "Referring physician address"],
  [tag(0x0008, 0x0094), "Referring physician phone"],
  [tag(0x0008, 0x1010), "Station name"],
  [tag(0x0008, 0x1040), "Department"],
  [tag(0x0008, 0x1048), "Physicians of record"],
  [tag(0x0008, 0x1050), "Performing physician"],
  [tag(0x0008, 0x1060), "Reading physician"],
  [tag(0x0008, 0x1070), "Operator"],
  [tag(0x0010, 0x0010), "Patient name"],
  [tag(0x0010, 0x0020), "Patient ID"],
  [tag(0x0010, 0x0021), "Patient ID issuer"],
  [tag(0x0010, 0x0030), "Birth date"],
  [tag(0x0010, 0x0032), "Birth time"],
  [tag(0x0010, 0x1000), "Other patient IDs"],
  [tag(0x0010, 0x1001), "Other patient names"],
  [tag(0x0010, 0x1005), "Birth name"],
  [tag(0x0010, 0x1040), "Patient address"],
  [tag(0x0010, 0x1060), "Mother's birth name"],
  [tag(0x0010, 0x2154), "Patient phone"],
  [tag(0x0010, 0x2160), "Ethnic group"],
  [tag(0x0010, 0x21b0), "Patient history"],
  [tag(0x0010, 0x4000), "Patient comments"],
  [tag(0x0020, 0x0010), "Study ID"],
  [tag(0x0032, 0x1032), "Requesting physician"],
  [tag(0x0038, 0x0010), "Admission ID"],
  [tag(0x0040, 0x0006), "Scheduled performing physician"],
  [tag(0x0040, 0x0244), "Procedure start date"],
  [tag(0x0040, 0x0253), "Procedure step ID"],
  [tag(0x0040, 0xa123), "Person name"],
]);

const BURNED_IN = tag(0x0028, 0x0301);
const TRANSFER_SYNTAX = tag(0x0002, 0x0010);
const PIXEL_DATA = tag(0x7fe0, 0x0010);
const ITEM = tag(0xfffe, 0xe000);
const ITEM_END = tag(0xfffe, 0xe00d);
const SEQUENCE_END = tag(0xfffe, 0xe0dd);
const UNDEFINED = 0xffffffff;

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
/** VRs holding text, which are blanked with spaces. */
const TEXT_VRS = new Set([
  "AE",
  "AS",
  "CS",
  "DA",
  "DS",
  "DT",
  "IS",
  "LO",
  "LT",
  "PN",
  "SH",
  "ST",
  "TM",
  "UC",
  "UI",
  "UR",
  "UT",
]);

export class DicomError extends Error {
  override name = "DicomError";
}

export interface Deidentified {
  bytes: Uint8Array;
  /** Names of the attributes that held a value and were cleared. */
  removed: string[];
  /** Private (vendor) text values cleared as well. */
  privateCleared: number;
  /** The file says text is burned into the pixels, which only a person can check. */
  burnedIn: boolean;
}

/** A copy of `input` without the patient's identity. Throws DicomError for files it cannot read. */
export function deidentify(input: Uint8Array): Deidentified {
  const bytes = input.slice();
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const text = (from: number, length: number) =>
    String.fromCharCode(...bytes.subarray(from, from + length)).replace(/[\0 ]+$/, "");
  if (text(128, 4) !== "DICM") throw new DicomError("not a DICOM Part 10 file");

  const removed = new Set<string>();
  let privateCleared = 0;
  let burnedIn = false;
  let syntax = "";

  const blank = (from: number, length: number, vr: string | null) => {
    if (length === 0 || from + length > bytes.length) return false;
    const before = bytes.subarray(from, from + length);
    if (before.every((b) => b === 0x20 || b === 0)) return false;
    before.fill(vr === null || TEXT_VRS.has(vr) ? 0x20 : 0);
    return true;
  };

  /** Walks elements from `offset` to `end`, or to a delimiter; returns where it stopped. */
  const walk = (offset: number, end: number, explicit: boolean): number => {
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

      if (t === PIXEL_DATA) return end;
      if (vr === "SQ" || (length === UNDEFINED && t !== ITEM)) {
        i = sequence(value, length, explicit);
        continue;
      }
      if (length === UNDEFINED) throw new DicomError("unexpected item with undefined length");
      if (value + length > bytes.length) throw new DicomError("the file is cut short");

      if (t === TRANSFER_SYNTAX) syntax = text(value, length);
      if (t === BURNED_IN) burnedIn = text(value, length).toUpperCase() === "YES";
      const name = IDENTIFYING.get(t);
      if (name) {
        if (blank(value, length, vr)) removed.add(name);
      } else if (group % 2 === 1 && vr !== null && TEXT_VRS.has(vr) && blank(value, length, vr)) {
        privateCleared += 1;
      }
      i = value + length;
      if (group === 0x0002 && (i >= end || view.getUint16(i, true) !== 0x0002)) return i;
    }
    return i;
  };

  /** Walks a sequence's items; returns the offset just after it. */
  const sequence = (offset: number, length: number, explicit: boolean): number => {
    const end = length === UNDEFINED ? bytes.length : offset + length;
    let i = offset;
    while (i + 8 <= end) {
      const t = tag(view.getUint16(i, true), view.getUint16(i + 2, true));
      const itemLength = view.getUint32(i + 4, true);
      if (t === SEQUENCE_END) return i + 8;
      if (t !== ITEM) throw new DicomError("broken sequence");
      if (itemLength === UNDEFINED) {
        i = walk(i + 8, bytes.length, explicit);
      } else {
        walk(i + 8, i + 8 + itemLength, explicit);
        i += 8 + itemLength;
      }
    }
    return end;
  };

  // File meta information is always explicit VR little endian.
  const afterMeta = walk(132, bytes.length, true);
  if (syntax === "1.2.840.10008.1.2.2") throw new DicomError("big endian DICOM is not supported");
  if (syntax === "1.2.840.10008.1.2.1.99") throw new DicomError("deflated DICOM is not supported");
  walk(afterMeta, bytes.length, syntax !== "1.2.840.10008.1.2");

  return { bytes, removed: [...removed], privateCleared, burnedIn };
}
