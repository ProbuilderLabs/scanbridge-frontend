import type { Study } from "@/lib/api/schemas";
import { CompressedImage, readImage } from "@/lib/dicom/image";
import { DicomError } from "@/lib/dicom/parse";
import { fromRgba, type Raster } from "./raster";

export type FileKind = Study["manifest"]["files"][number]["kind"];

/** What the viewer can do with one study file. */
export type Loaded =
  | { kind: "image"; raster: Raster; frames: number }
  | { kind: "pdf"; blob: Blob }
  /** Cannot be drawn here; the reader can open the original elsewhere. */
  | { kind: "original"; blob: Blob; reason: "compressed" | "unreadable"; detail: string };

export type PhotoDecoder = (
  blob: Blob,
) => Promise<{ width: number; height: number; data: Uint8ClampedArray }>;

const MIME: Record<FileKind, string> = {
  dicom: "application/dicom",
  jpeg: "image/jpeg",
  png: "image/png",
  pdf: "application/pdf",
};

export async function loadFile(
  kind: FileKind,
  bytes: Uint8Array,
  decode: PhotoDecoder = decodePhoto,
): Promise<Loaded> {
  const blob = new Blob([bytes as BlobPart], { type: MIME[kind] });
  if (kind === "pdf") return { kind: "pdf", blob };
  if (kind !== "dicom") return { kind: "image", raster: fromRgba(await decode(blob)), frames: 1 };
  try {
    const image = readImage(bytes);
    return { kind: "image", raster: image, frames: image.frames };
  } catch (error) {
    if (!(error instanceof DicomError)) throw error;
    const reason = error instanceof CompressedImage ? "compressed" : "unreadable";
    return { kind: "original", blob, reason, detail: error.message };
  }
}

/** Photos larger than this on their long side are scaled down to save memory. */
export const MAX_PHOTO_SIDE = 4096;

export async function decodePhoto(blob: Blob) {
  const bitmap = await createImageBitmap(blob);
  const scale = Math.min(1, MAX_PHOTO_SIDE / Math.max(bitmap.width, bitmap.height));
  const width = Math.round(bitmap.width * scale);
  const height = Math.round(bitmap.height * scale);
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  const context = canvas.getContext("2d");
  if (!context) throw new Error("this browser cannot draw images");
  context.drawImage(bitmap, 0, 0, width, height);
  bitmap.close();
  return context.getImageData(0, 0, width, height);
}
