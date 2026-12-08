// Removes the patient's identity from a DICOM file in the browser, before it
// is uploaded. Values are overwritten in place with spaces (or zeros for
// binary data), so every length and offset stays the same and the file keeps
// opening in any viewer. Clinically useful fields such as sex, age and study
// date stay. Based on the DICOM PS3.15 basic confidentiality profile.

import { DicomError, PIXEL_DATA, tag, walkDicom } from "@/lib/dicom/parse";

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

export { DicomError };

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
  const removed = new Set<string>();
  let privateCleared = 0;
  let burnedIn = false;

  const blank = (from: number, length: number, vr: string | null) => {
    if (length === 0 || from + length > bytes.length) return false;
    const before = bytes.subarray(from, from + length);
    if (before.every((b) => b === 0x20 || b === 0)) return false;
    before.fill(vr === null || TEXT_VRS.has(vr) ? 0x20 : 0);
    return true;
  };

  walkDicom(bytes, (e, file) => {
    if (e.tag === PIXEL_DATA) return;
    if (e.tag === BURNED_IN) burnedIn = file.text(e.offset, e.length).toUpperCase() === "YES";
    const name = IDENTIFYING.get(e.tag);
    if (name) {
      if (blank(e.offset, e.length, e.vr)) removed.add(name);
    } else if (
      e.group % 2 === 1 &&
      e.vr !== null &&
      TEXT_VRS.has(e.vr) &&
      blank(e.offset, e.length, e.vr)
    ) {
      privateCleared += 1;
    }
  });

  return { bytes, removed: [...removed], privateCleared, burnedIn };
}
