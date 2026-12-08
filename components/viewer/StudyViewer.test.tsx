import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Study } from "@/lib/api/schemas";
import type { Loaded } from "@/lib/viewer/load";
import type { Raster } from "@/lib/viewer/raster";
import { type LoadFile, StudyViewer } from "./StudyViewer";

beforeAll(() => {
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
  URL.createObjectURL = vi.fn(() => "blob:file");
  URL.revokeObjectURL = vi.fn();
});

const study: Study = {
  studyId: "8d1c0a52-7f0e-4c43-9d29-2f8a4d6b3e10",
  role: "reader",
  caseId: "1050",
  studyHash: "a".repeat(64),
  manifest: {
    version: 1,
    modality: 1,
    files: [
      { index: 0, kind: "dicom", bytes: 2_400_000, sha256: "b".repeat(64) },
      { index: 1, kind: "pdf", bytes: 90_000, sha256: "c".repeat(64) },
      { index: 2, kind: "dicom", bytes: 1_000, sha256: "d".repeat(64) },
    ],
  },
  brief: null,
};

const raster: Raster = {
  width: 2,
  height: 2,
  channels: 1,
  data: new Float32Array(4),
  range: { min: 0, max: 10 },
  window: { center: 5, width: 10 },
  inverted: false,
};

function setup(load: LoadFile) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <StudyViewer study={study} load={load} watermark="Viewed by Dr Ama" />
    </QueryClientProvider>,
  );
}

const results: Record<number, Loaded> = {
  0: { kind: "image", raster, frames: 1 },
  1: { kind: "pdf", blob: new Blob(["%PDF"], { type: "application/pdf" }) },
  2: {
    kind: "original",
    blob: new Blob(["x"]),
    reason: "compressed",
    detail: "compressed pixel data",
  },
};

describe("StudyViewer", () => {
  it("opens the first file and moves between files", async () => {
    const load = vi.fn(async (index: number) => results[index] as Loaded);
    setup(load);
    expect(screen.getByRole("status")).toHaveTextContent("Loading file 1 of 3");
    expect(await screen.findByRole("application")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /1\. DICOM 2\.3 MB/ })).toHaveAttribute(
      "aria-pressed",
      "true",
    );

    fireEvent.click(screen.getByRole("button", { name: /2\. PDF/ }));
    await waitFor(() =>
      expect(document.querySelector("object")).toHaveAttribute("data", "blob:file"),
    );
    expect(load).toHaveBeenLastCalledWith(1, expect.any(AbortSignal));

    fireEvent.click(screen.getByRole("button", { name: /3\. DICOM/ }));
    expect(await screen.findByText(/compressed, which the viewer cannot draw/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Save case-1050-file-3.dcm" })).toHaveAttribute(
      "download",
      "case-1050-file-3.dcm",
    );
  });

  it("offers a retry when a file fails to load", async () => {
    const load = vi
      .fn<LoadFile>()
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue(results[0] as Loaded);
    setup(load);
    fireEvent.click(await screen.findByRole("button", { name: "Try again" }));
    expect(await screen.findByRole("application")).toBeInTheDocument();
  });
});
