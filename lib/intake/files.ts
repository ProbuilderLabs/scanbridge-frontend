// Checks a facility's files before anything is uploaded. The API checks again;
// this is so the facility hears about a wrong file at once, not after a slow
// upload. Kinds come from the bytes, never the file name, like the API does.

export type FileKind = "dicom" | "jpeg" | "png" | "pdf";

/** Same limits as the API's intake. */
export const LIMITS = { maxFiles: 50, maxFileBytes: 100 * 1024 * 1024 } as const;

/** Enough bytes to recognise every kind: DICOM puts "DICM" after a 128 byte preamble. */
export const SNIFF_BYTES = 132;

export function sniff(bytes: Uint8Array): FileKind | null {
  const at = (offset: number, ...sig: number[]) =>
    bytes.length >= offset + sig.length && sig.every((b, i) => bytes[offset + i] === b);
  if (at(128, 0x44, 0x49, 0x43, 0x4d)) return "dicom";
  if (at(0, 0xff, 0xd8, 0xff)) return "jpeg";
  if (at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return "png";
  if (at(0, 0x25, 0x50, 0x44, 0x46, 0x2d)) return "pdf";
  return null;
}

export const KIND_LABEL: Record<FileKind, string> = {
  dicom: "DICOM",
  jpeg: "JPEG",
  png: "PNG",
  pdf: "PDF",
};

/** What each live modality takes. A PDF only makes sense for an ECG printout. */
export const ACCEPTED: Record<number, readonly FileKind[]> = {
  1: ["dicom", "jpeg", "png"],
  2: ["dicom", "jpeg", "png", "pdf"],
};

export function acceptsKind(modality: number, kind: FileKind): boolean {
  return (ACCEPTED[modality] ?? []).includes(kind);
}

/** "6.2 MB", "820 KB" */
export function formatBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

export type FileProblem =
  | { code: "empty" }
  | { code: "too_large" }
  | { code: "unknown_kind" }
  | { code: "wrong_kind"; kind: FileKind };

export function describeProblem(p: FileProblem, modalityLabel: string): string {
  switch (p.code) {
    case "empty":
      return "This file is empty.";
    case "too_large":
      return `Larger than ${formatBytes(LIMITS.maxFileBytes)}.`;
    case "unknown_kind":
      return "Not a DICOM, JPEG, PNG or PDF file.";
    case "wrong_kind":
      return `A ${KIND_LABEL[p.kind]} cannot be sent for a ${modalityLabel}.`;
  }
}

/** The kind of one file and anything that stops it being sent. */
export function checkFile(
  size: number,
  head: Uint8Array,
  modality: number,
): { kind: FileKind | null; problem: FileProblem | null } {
  if (size === 0) return { kind: null, problem: { code: "empty" } };
  const kind = sniff(head);
  if (!kind) return { kind, problem: { code: "unknown_kind" } };
  if (size > LIMITS.maxFileBytes) return { kind, problem: { code: "too_large" } };
  if (!acceptsKind(modality, kind)) return { kind, problem: { code: "wrong_kind", kind } };
  return { kind, problem: null };
}

/** How many more files fit in one study. */
export function roomFor(current: number): number {
  return Math.max(0, LIMITS.maxFiles - current);
}
