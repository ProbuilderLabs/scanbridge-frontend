"use client";

import { useQuery } from "@tanstack/react-query";
import { type ReactNode, useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { keys } from "@/lib/api/keys";
import type { Study } from "@/lib/api/schemas";
import { cx } from "@/lib/cx";
import { formatBytes, KIND_LABEL } from "@/lib/intake/files";
import type { Loaded } from "@/lib/viewer/load";
import { ImageStage } from "./ImageStage";
import type { ReportTarget } from "./MeasurePanel";

export type LoadFile = (index: number, signal: AbortSignal) => Promise<Loaded>;

export interface StudyMeasure {
  /** Where one file's measurements are kept on the device. */
  storageKey?(index: number): string;
  report?: ReportTarget;
}

const EXTENSION = { dicom: "dcm", jpeg: "jpg", png: "png", pdf: "pdf" } as const;

/** Every file of a study, one at a time, with a list to move between them. */
export function StudyViewer({
  study,
  load,
  watermark,
  measure,
}: {
  study: Study;
  load: LoadFile;
  watermark: string;
  measure?: StudyMeasure;
}) {
  const files = study.manifest.files;
  const [index, setIndex] = useState(files[0]?.index ?? 0);
  const entry = files.find((f) => f.index === index);
  const position = files.findIndex((f) => f.index === index) + 1;
  const file = useQuery({
    queryKey: keys.studyFile(study.studyId, index),
    queryFn: ({ signal }) => load(index, signal),
    // Study files never change, but they are large: keep only recent ones.
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 5 * 60_000,
  });
  const name = `case-${study.caseId ?? study.studyId}-file-${index + 1}.${EXTENSION[entry?.kind ?? "dicom"]}`;

  return (
    <div className="flex h-full min-h-0 flex-col bg-viewer">
      {files.length > 1 && (
        <ul
          aria-label="Files in this study"
          className="flex gap-1 overflow-x-auto border-b border-night-line bg-night px-2 py-1.5"
        >
          {files.map((f, i) => (
            <li key={f.index}>
              <button
                type="button"
                aria-pressed={f.index === index}
                onClick={() => setIndex(f.index)}
                className={cx(
                  "min-h-9 rounded-md px-3 text-left text-sm whitespace-nowrap",
                  f.index === index
                    ? "bg-night-hover font-semibold text-slate-50"
                    : "text-slate-400 hover:text-slate-200",
                )}
              >
                {i + 1}. {KIND_LABEL[f.kind]}{" "}
                <span className="font-mono text-xs text-slate-500">{formatBytes(f.bytes)}</span>
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="min-h-0 flex-1">
        {file.isPending ? (
          <p role="status" className="flex h-full items-center justify-center text-slate-400">
            Loading file {position} of {files.length}…
          </p>
        ) : file.isError ? (
          <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="font-semibold text-slate-100">We could not load this file</p>
            <p className="text-sm text-slate-400">Check your connection and try again.</p>
            <Button variant="bright" onClick={() => file.refetch()}>
              Try again
            </Button>
          </div>
        ) : file.data.kind === "image" ? (
          <ImageStage
            key={index}
            raster={file.data.raster}
            frames={file.data.frames}
            watermark={watermark}
            measure={{
              storageKey: measure?.storageKey?.(index),
              image: position,
              report: measure?.report,
            }}
          />
        ) : file.data.kind === "pdf" ? (
          <BlobView blob={file.data.blob}>
            {(url) => (
              <object data={url} type="application/pdf" className="h-full w-full bg-white">
                <OpenOriginal url={url} name={name} note="This browser cannot show PDFs here." />
              </object>
            )}
          </BlobView>
        ) : (
          <BlobView blob={file.data.blob}>
            {(url) => (
              <OpenOriginal
                url={url}
                name={name}
                note={
                  file.data.kind === "original" && file.data.reason === "compressed"
                    ? "This DICOM is compressed, which the viewer cannot draw yet."
                    : "The viewer could not read this DICOM file."
                }
              />
            )}
          </BlobView>
        )}
      </div>
    </div>
  );
}

/** Gives children an object URL for the blob and revokes it when done. */
function BlobView({ blob, children }: { blob: Blob; children: (url: string) => ReactNode }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const next = URL.createObjectURL(blob);
    setUrl(next);
    return () => URL.revokeObjectURL(next);
  }, [blob]);
  return url ? children(url) : null;
}

function OpenOriginal({ url, name, note }: { url: string; name: string; note: string }) {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-3 p-6 text-center">
      <p className="max-w-sm text-slate-200">{note}</p>
      <p className="max-w-sm text-sm text-slate-400">
        Save the file and open it in your own DICOM viewer. Patient details were removed before
        upload.
      </p>
      <a
        href={url}
        download={name}
        className="inline-flex min-h-11 items-center rounded-lg bg-teal-400 px-4 font-semibold text-teal-950 hover:bg-teal-300"
      >
        Save {name}
      </a>
    </div>
  );
}
