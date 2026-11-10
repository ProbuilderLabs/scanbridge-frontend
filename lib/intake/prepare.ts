// Turns the files a facility picks into what is safe to upload, and says
// which ones a person still has to look at. Nothing here leaves the browser.
import { DicomError, deidentify } from "./dicom";
import { checkFile, describeProblem, type FileKind, SNIFF_BYTES } from "./files";
import { cleanImage, hasMetadata, type Painter, type Rect } from "./image";

export type Review =
  /** Nothing left for a person to do. */
  | "clean"
  /** A photo: a person must look for names and paint over them. */
  | "paint"
  /** A PDF, or DICOM with text burned in: a person must confirm, nothing can be painted here. */
  | "confirm";

export interface PreparedFile {
  id: string;
  name: string;
  size: number;
  kind: FileKind | null;
  /** Why the file cannot be sent, or null. */
  problem: string | null;
  review: Review;
  /** What was removed automatically, for the facility to see. */
  notes: string[];
  /** Cleaned DICOM bytes, ready to send. */
  dicom?: Uint8Array;
  original: File;
}

let counter = 0;

const bytesOf = async (file: Blob): Promise<Uint8Array> => new Uint8Array(await file.arrayBuffer());

export async function prepareFile(
  file: File,
  modality: number,
  modalityLabel: string,
): Promise<PreparedFile> {
  counter += 1;
  const base = {
    id: `f${counter}`,
    name: file.name,
    size: file.size,
    original: file,
    notes: [] as string[],
  };
  const head = await bytesOf(file.slice(0, SNIFF_BYTES));
  const { kind, problem } = checkFile(file.size, head, modality);
  if (problem)
    return { ...base, kind, problem: describeProblem(problem, modalityLabel), review: "clean" };

  if (kind === "dicom") {
    try {
      const out = deidentify(await bytesOf(file));
      const notes = [
        out.removed.length
          ? `${out.removed.length} patient field${out.removed.length === 1 ? "" : "s"} removed`
          : "No patient fields found",
      ];
      if (out.privateCleared)
        notes.push(
          `${out.privateCleared} vendor note${out.privateCleared === 1 ? "" : "s"} cleared`,
        );
      if (out.burnedIn) notes.push("The file says text is burned into the image");
      return {
        ...base,
        kind,
        problem: null,
        review: out.burnedIn ? "confirm" : "clean",
        notes,
        dicom: out.bytes,
      };
    } catch (error) {
      const reason = error instanceof DicomError ? error.message : "it could not be read";
      return {
        ...base,
        kind,
        problem: `Cannot clean this DICOM safely: ${reason}.`,
        review: "clean",
      };
    }
  }

  if (kind === "pdf") {
    return {
      ...base,
      kind,
      problem: null,
      review: "confirm",
      notes: ["PDFs are sent as they are"],
    };
  }

  const meta = hasMetadata(await bytesOf(file.slice(0, 256 * 1024)));
  return {
    ...base,
    kind,
    problem: null,
    review: "paint",
    notes: [meta ? "Camera details will be removed" : "No hidden details found"],
  };
}

/** The bytes to upload for a prepared file, with the facility's boxes painted in. */
export async function finalizeFile(
  file: PreparedFile,
  boxes: readonly Rect[],
  painter?: Painter,
): Promise<File> {
  if (file.problem) throw new Error(`${file.name} cannot be sent`);
  if (file.dicom)
    return new File([file.dicom.slice().buffer], file.name, { type: "application/dicom" });
  if (file.kind === "jpeg" || file.kind === "png") {
    const blob = await cleanImage(file.original, file.kind, boxes, painter);
    return new File([blob], file.name, { type: blob.type });
  }
  return file.original;
}

/** True once every file can be sent and every file that needs a person has been looked at. */
export function readyToSend(files: readonly PreparedFile[], checked: ReadonlySet<string>): boolean {
  return (
    files.length > 0 &&
    files.every((f) => !f.problem && (f.review === "clean" || checked.has(f.id)))
  );
}
