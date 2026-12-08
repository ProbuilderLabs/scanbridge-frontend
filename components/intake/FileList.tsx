"use client";

import { type DragEvent, useRef, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { cx } from "@/lib/cx";
import { formatBytes, KIND_LABEL, LIMITS } from "@/lib/intake/files";
import type { PreparedFile } from "@/lib/intake/prepare";

export function DropZone({
  onFiles,
  disabled,
  room,
}: {
  onFiles(files: File[]): void;
  disabled: boolean;
  room: number;
}) {
  const input = useRef<HTMLInputElement>(null);
  const [over, setOver] = useState(false);
  const drop = (e: DragEvent) => {
    e.preventDefault();
    setOver(false);
    if (!disabled) onFiles([...e.dataTransfer.files]);
  };
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: dropping is a shortcut; the button inside is the keyboard path
    <div
      onDragOver={(e) => {
        e.preventDefault();
        setOver(true);
      }}
      onDragLeave={() => setOver(false)}
      onDrop={drop}
      className={cx(
        "rounded-xl border-2 border-dashed px-6 py-8 text-center",
        over ? "border-teal-600 bg-teal-50" : "border-slate-300 bg-slate-50",
      )}
    >
      <p className="font-semibold text-slate-900">Drop DICOM files, photos or a PDF here</p>
      <p className="mt-1 text-sm text-slate-600">
        Up to {LIMITS.maxFiles} files, {formatBytes(LIMITS.maxFileBytes)} each.{" "}
        {room < LIMITS.maxFiles && `${room} more can be added.`}
      </p>
      <label
        className={cx(
          "mt-4 inline-flex min-h-11 cursor-pointer items-center rounded-lg border border-slate-300 bg-white px-4 font-semibold text-slate-800 hover:bg-slate-100",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        Choose files
        <input
          ref={input}
          type="file"
          multiple
          disabled={disabled}
          className="sr-only"
          accept=".dcm,application/dicom,image/jpeg,image/png,application/pdf"
          onChange={(e) => {
            onFiles([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </label>
      <label
        className={cx(
          "mt-3 flex min-h-12 cursor-pointer items-center justify-center rounded-lg bg-teal-700 px-4 font-semibold text-white hover:bg-teal-800 sm:hidden",
          disabled && "pointer-events-none opacity-50",
        )}
      >
        Take a photo
        <input
          type="file"
          accept="image/*"
          capture="environment"
          disabled={disabled}
          className="sr-only"
          onChange={(e) => {
            onFiles([...(e.target.files ?? [])]);
            e.target.value = "";
          }}
        />
      </label>
    </div>
  );
}

function status(file: PreparedFile, checked: boolean) {
  if (file.problem) return { tone: "red" as const, label: "Cannot send" };
  if (file.review === "clean" || checked) return { tone: "green" as const, label: "Ready" };
  return {
    tone: "amber" as const,
    label: file.review === "paint" ? "Check for names" : "Confirm it is clean",
  };
}

export function FileList({
  files,
  checked,
  selected,
  onSelect,
  onRemove,
  locked,
}: {
  files: readonly PreparedFile[];
  checked: ReadonlySet<string>;
  selected: string | null;
  onSelect(id: string): void;
  onRemove(id: string): void;
  locked: boolean;
}) {
  if (files.length === 0) return null;
  return (
    <ul className="mt-4 divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
      {files.map((f, i) => {
        const s = status(f, checked.has(f.id));
        const reviewable = !f.problem && f.review !== "clean";
        return (
          <li
            key={f.id}
            className={cx(
              "flex flex-wrap items-center gap-3 px-4 py-3",
              selected === f.id && "bg-teal-50",
            )}
          >
            <Badge>{f.kind ? KIND_LABEL[f.kind] : "File"}</Badge>
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium text-slate-900">
                {f.kind === "dicom" ? `Image ${i + 1}` : f.name} · {formatBytes(f.size)}
              </p>
              <p className={cx("text-sm", f.problem ? "text-red-700" : "text-slate-600")}>
                {f.problem ?? f.notes.join(". ")}
              </p>
            </div>
            <Badge tone={s.tone}>{s.label}</Badge>
            {reviewable && (
              <button
                type="button"
                aria-label={`Check ${f.name}`}
                onClick={() => onSelect(f.id)}
                className="min-h-11 px-2 text-sm font-semibold text-teal-700 hover:underline"
              >
                {selected === f.id ? "Checking" : "Check"}
              </button>
            )}
            <button
              type="button"
              disabled={locked}
              aria-label={`Remove ${f.name}`}
              onClick={() => onRemove(f.id)}
              className="min-h-11 px-2 text-sm font-semibold text-slate-600 hover:text-slate-900 disabled:opacity-40"
            >
              Remove
            </button>
          </li>
        );
      })}
    </ul>
  );
}
