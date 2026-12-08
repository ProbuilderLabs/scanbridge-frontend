import { describe, expect, it } from "vitest";
import { ascii, dicomFile, explicit, implicit, u16, u32 } from "@/test/dicom";
import { CompressedImage, readImage } from "./image";
import { DicomError } from "./parse";

const EXPLICIT = "1.2.840.10008.1.2.1";
const words = (values: number[]) => values.flatMap((v) => u16(v & 0xffff));

function image(
  pixels: number[],
  extra: number[] = [],
  shape = { rows: 2, columns: 2, bits: 16, stored: 16 },
) {
  return dicomFile(EXPLICIT, [
    ...explicit(0x0028, 0x0002, "US", u16(1)),
    ...explicit(0x0028, 0x0010, "US", u16(shape.rows)),
    ...explicit(0x0028, 0x0011, "US", u16(shape.columns)),
    ...explicit(0x0028, 0x0100, "US", u16(shape.bits)),
    ...explicit(0x0028, 0x0101, "US", u16(shape.stored)),
    ...extra,
    ...explicit(
      0x7fe0,
      0x0010,
      shape.bits === 8 ? "OB" : "OW",
      shape.bits === 8 ? pixels : words(pixels),
    ),
  ]);
}

describe("readImage", () => {
  it("reads 16 bit grey pixels with the file's window", () => {
    const out = readImage(
      image(
        [0, 1000, 2000, 4095],
        [
          ...explicit(0x0028, 0x0004, "CS", "MONOCHROME2"),
          ...explicit(0x0028, 0x1050, "DS", "2048\\1024"),
          ...explicit(0x0028, 0x1051, "DS", "4096\\2048"),
        ],
      ),
    );
    expect([...out.data]).toEqual([0, 1000, 2000, 4095]);
    expect(out).toMatchObject({ width: 2, height: 2, channels: 1, frames: 1, inverted: false });
    expect(out.window).toEqual({ center: 2048, width: 4096 });
    expect(out.range).toEqual({ min: 0, max: 4095 });
  });

  it("sign extends stored bits, ignores bits above them and rescales", () => {
    const out = readImage(
      image(
        [0x0fff, 0x0800, 0xf001, 0x07ff],
        [
          ...explicit(0x0028, 0x0103, "US", u16(1)),
          ...explicit(0x0028, 0x1052, "DS", "-1024"),
          ...explicit(0x0028, 0x1053, "DS", "2"),
        ],
        { rows: 2, columns: 2, bits: 16, stored: 12 },
      ),
    );
    expect([...out.data]).toEqual([-1 * 2 - 1024, -2048 * 2 - 1024, 1 * 2 - 1024, 2047 * 2 - 1024]);
    expect(out.window).toBeNull();
  });

  it("opens MONOCHROME1 inverted and reads 8 bit pixels", () => {
    const out = readImage(
      image([0, 255], explicit(0x0028, 0x0004, "CS", "MONOCHROME1"), {
        rows: 1,
        columns: 2,
        bits: 8,
        stored: 8,
      }),
    );
    expect(out.inverted).toBe(true);
    expect([...out.data]).toEqual([0, 255]);
  });

  it("reads pixel spacing, falling back to the spacing at the detector", () => {
    const at = (extra: number[]) => readImage(image([1, 2, 3, 4], extra)).spacing;
    expect(at(explicit(0x0028, 0x0030, "DS", "0.2\\0.143"))).toEqual({
      x: 0.143,
      y: 0.2,
      source: "patient",
    });
    expect(
      at([
        ...explicit(0x0018, 0x1164, "DS", "0.15\\0.15"),
        ...explicit(0x0028, 0x0030, "DS", "0.1\\0.1"),
      ]),
    ).toMatchObject({ x: 0.1, source: "patient" });
    expect(at(explicit(0x0018, 0x1164, "DS", "0.15\\0.15"))).toEqual({
      x: 0.15,
      y: 0.15,
      source: "detector",
    });
    expect(at(explicit(0x0028, 0x0030, "DS", "0\\abc"))).toBeNull();
    expect(at([])).toBeNull();
  });

  it("reads interleaved and planar RGB", () => {
    const rgb = (planar: number, pixels: number[]) =>
      dicomFile(EXPLICIT, [
        ...explicit(0x0028, 0x0002, "US", u16(3)),
        ...explicit(0x0028, 0x0004, "CS", "RGB"),
        ...explicit(0x0028, 0x0006, "US", u16(planar)),
        ...explicit(0x0028, 0x0010, "US", u16(1)),
        ...explicit(0x0028, 0x0011, "US", u16(2)),
        ...explicit(0x0028, 0x0100, "US", u16(8)),
        ...explicit(0x7fe0, 0x0010, "OB", pixels),
      ]);
    const want = [1, 2, 3, 4, 5, 6];
    expect([...readImage(rgb(0, [1, 2, 3, 4, 5, 6])).data]).toEqual(want);
    expect([...readImage(rgb(1, [1, 4, 2, 5, 3, 6])).data]).toEqual(want);
    expect(readImage(rgb(0, want)).channels).toBe(3);
  });

  it("reads implicit VR files and counts frames", () => {
    const bytes = dicomFile("1.2.840.10008.1.2", [
      ...implicit(0x0028, 0x0008, "3"),
      ...implicit(0x0028, 0x0010, u16(1)),
      ...implicit(0x0028, 0x0011, u16(1)),
      ...implicit(0x0028, 0x0100, u16(16)),
      ...implicit(0x7fe0, 0x0010, words([7, 8, 9])),
    ]);
    const out = readImage(bytes);
    expect(out.frames).toBe(3);
    expect([...out.data]).toEqual([7]);
  });

  it("ignores the size and pixels of an icon image inside a sequence", () => {
    const icon = [
      ...explicit(0x0028, 0x0010, "US", u16(64)),
      ...explicit(0x0028, 0x0011, "US", u16(64)),
    ];
    const item = [...u16(0xfffe), ...u16(0xe000), ...u32(icon.length), ...icon];
    const sequence = [
      ...u16(0x0088),
      ...u16(0x0200),
      ...ascii("SQ"),
      0,
      0,
      ...u32(item.length),
      ...item,
    ];
    const out = readImage(image([1, 2, 3, 4], sequence));
    expect(out.width).toBe(2);
  });

  it("says when pixel data is compressed", () => {
    const bytes = dicomFile("1.2.840.10008.1.2.4.90", [
      ...explicit(0x0028, 0x0010, "US", u16(2)),
      ...u16(0x7fe0),
      ...u16(0x0010),
      ...ascii("OB"),
      0,
      0,
      ...u32(0xffffffff),
    ]);
    expect(() => readImage(bytes)).toThrow(CompressedImage);
    expect(() => readImage(bytes)).toThrow(/1\.2\.840\.10008\.1\.2\.4\.90/);
  });

  it("refuses images it cannot draw", () => {
    expect(() => readImage(dicomFile(EXPLICIT, []))).toThrow(/no image/);
    expect(() =>
      readImage(image([1, 2, 3, 4], explicit(0x0028, 0x0004, "CS", "PALETTE COLOR"))),
    ).toThrow(/PALETTE COLOR/);
    expect(() => readImage(image([1, 2, 3]))).toThrow(/cut short/);
    expect(() => readImage(image([1, 2, 3]))).toThrow(DicomError);
  });
});
