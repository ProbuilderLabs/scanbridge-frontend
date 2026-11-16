import { describe, expect, it, vi } from "vitest";
import { ascii, dicomFile, explicit, u16, u32 } from "@/test/dicom";
import { loadFile } from "./load";

const grey = dicomFile("1.2.840.10008.1.2.1", [
  ...explicit(0x0028, 0x0010, "US", u16(1)),
  ...explicit(0x0028, 0x0011, "US", u16(2)),
  ...explicit(0x0028, 0x0100, "US", u16(8)),
  ...explicit(0x7fe0, 0x0010, "OB", [10, 20]),
]);

describe("loadFile", () => {
  it("draws uncompressed DICOM", async () => {
    const loaded = await loadFile("dicom", grey);
    expect(loaded.kind).toBe("image");
    if (loaded.kind === "image") expect([...loaded.raster.data]).toEqual([10, 20]);
  });

  it("offers the original for compressed or unreadable DICOM", async () => {
    const compressed = dicomFile("1.2.840.10008.1.2.4.50", [
      ...explicit(0x0028, 0x0010, "US", u16(1)),
      ...u16(0x7fe0),
      ...u16(0x0010),
      ...ascii("OB"),
      0,
      0,
      ...u32(0xffffffff),
    ]);
    const loaded = await loadFile("dicom", compressed);
    expect(loaded).toMatchObject({ kind: "original", reason: "compressed" });
    if (loaded.kind === "original") expect(loaded.blob.type).toBe("application/dicom");

    expect(await loadFile("dicom", new Uint8Array(10))).toMatchObject({
      kind: "original",
      reason: "unreadable",
    });
  });

  it("decodes photos into colour rasters and keeps PDFs as they are", async () => {
    const decode = vi.fn(async (_blob: Blob) => ({
      width: 1,
      height: 1,
      data: new Uint8ClampedArray([9, 8, 7, 255]),
    }));
    const photo = await loadFile("jpeg", new Uint8Array([0xff, 0xd8]), decode);
    expect(decode.mock.calls[0]?.[0].type).toBe("image/jpeg");
    if (photo.kind === "image") expect([...photo.raster.data]).toEqual([9, 8, 7]);

    const pdf = await loadFile("pdf", new Uint8Array([0x25]), decode);
    expect(pdf.kind).toBe("pdf");
    if (pdf.kind === "pdf") expect(pdf.blob.type).toBe("application/pdf");
  });
});
