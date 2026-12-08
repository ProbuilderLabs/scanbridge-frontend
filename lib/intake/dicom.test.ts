import { describe, expect, it } from "vitest";
import { DicomError, deidentify } from "./dicom";

// A tiny DICOM writer, just enough to build test files.
const pad = (s: string, fill = " ") => (s.length % 2 ? s + fill : s);
const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const u16 = (n: number) => [n & 0xff, n >> 8];
const u32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const LONG = new Set(["OB", "OW", "SQ", "UN", "UT"]);

function explicit(group: number, element: number, vr: string, value: number[] | string): number[] {
  const data = typeof value === "string" ? ascii(pad(value, vr === "UI" ? "\0" : " ")) : value;
  const head = [...u16(group), ...u16(element), ...ascii(vr)];
  return LONG.has(vr)
    ? [...head, 0, 0, ...u32(data.length), ...data]
    : [...head, ...u16(data.length), ...data];
}

function implicit(group: number, element: number, value: string): number[] {
  const data = ascii(pad(value));
  return [...u16(group), ...u16(element), ...u32(data.length), ...data];
}

function file(syntax: string, body: number[]): Uint8Array {
  const meta = explicit(0x0002, 0x0010, "UI", syntax);
  const group = explicit(0x0002, 0x0000, "UL", u32(meta.length));
  return new Uint8Array([...new Array(128).fill(0), ...ascii("DICM"), ...group, ...meta, ...body]);
}

const read = (bytes: Uint8Array) => String.fromCharCode(...bytes);

describe("deidentify", () => {
  it("blanks identifying text and keeps clinical fields and lengths", () => {
    const input = file("1.2.840.10008.1.2.1", [
      ...explicit(0x0008, 0x0080, "LO", "Lagos Harbour Clinic"),
      ...explicit(0x0010, 0x0010, "PN", "ADEBAYO^FOLAKE"),
      ...explicit(0x0010, 0x0020, "LO", "HB-2291"),
      ...explicit(0x0010, 0x0030, "DA", "19880314"),
      ...explicit(0x0010, 0x0040, "CS", "F"),
      ...explicit(0x0010, 0x1010, "AS", "038Y"),
      ...explicit(0x7fe0, 0x0010, "OW", [1, 2, 3, 4]),
    ]);
    const out = deidentify(input);
    const text = read(out.bytes);
    expect(text).not.toContain("ADEBAYO");
    expect(text).not.toContain("HB-2291");
    expect(text).not.toContain("19880314");
    expect(text).not.toContain("Lagos Harbour");
    expect(text).toContain("038Y");
    expect(out.bytes.length).toBe(input.length);
    expect(out.bytes.slice(-4)).toEqual(new Uint8Array([1, 2, 3, 4]));
    expect(out.removed).toEqual(["Institution name", "Patient name", "Patient ID", "Birth date"]);
    expect(input).not.toEqual(out.bytes);
  });

  it("clears names nested inside sequences of undefined length", () => {
    const item = [...explicit(0x0010, 0x0010, "PN", "OKAFOR^LEO")];
    const sequence = [
      ...u16(0x0008),
      ...u16(0x1120),
      ...ascii("SQ"),
      0,
      0,
      ...u32(0xffffffff),
      ...u16(0xfffe),
      ...u16(0xe000),
      ...u32(0xffffffff),
      ...item,
      ...u16(0xfffe),
      ...u16(0xe00d),
      ...u32(0),
      ...u16(0xfffe),
      ...u16(0xe0dd),
      ...u32(0),
    ];
    const out = deidentify(
      file("1.2.840.10008.1.2.1", [...sequence, ...explicit(0x0010, 0x0020, "LO", "ID7")]),
    );
    expect(read(out.bytes)).not.toContain("OKAFOR");
    expect(read(out.bytes)).not.toContain("ID7");
    expect(out.removed).toEqual(["Patient name", "Patient ID"]);
  });

  it("clears names inside a sequence with defined lengths", () => {
    const element = explicit(0x0010, 0x0010, "PN", "BELLO^OLA");
    const item = [...u16(0xfffe), ...u16(0xe000), ...u32(element.length), ...element];
    const sequence = [
      ...u16(0x0008),
      ...u16(0x1120),
      ...ascii("SQ"),
      0,
      0,
      ...u32(item.length),
      ...item,
    ];
    const out = deidentify(
      file("1.2.840.10008.1.2.1", [...sequence, ...explicit(0x0010, 0x0040, "CS", "M")]),
    );
    expect(read(out.bytes)).not.toContain("BELLO");
    expect(out.removed).toEqual(["Patient name"]);
  });

  it("reads implicit VR files and private text", () => {
    const out = deidentify(file("1.2.840.10008.1.2", [...implicit(0x0010, 0x0010, "MENSAH^AMA")]));
    expect(read(out.bytes)).not.toContain("MENSAH");

    const vendor = deidentify(
      file("1.2.840.10008.1.2.1", explicit(0x0009, 0x1010, "LO", "Ward 3 bed 12")),
    );
    expect(read(vendor.bytes)).not.toContain("Ward 3");
    expect(vendor.privateCleared).toBe(1);
  });

  it("reports text burned into the pixels", () => {
    const out = deidentify(file("1.2.840.10008.1.2.1", explicit(0x0028, 0x0301, "CS", "YES")));
    expect(out.burnedIn).toBe(true);
    expect(deidentify(file("1.2.840.10008.1.2.1", [])).burnedIn).toBe(false);
  });

  it("refuses files it cannot read safely", () => {
    expect(() => deidentify(new Uint8Array(200))).toThrow(DicomError);
    expect(() => deidentify(file("1.2.840.10008.1.2.2", []))).toThrow(/big endian/);
    const cut = file("1.2.840.10008.1.2.1", explicit(0x0010, 0x0010, "PN", "NAME^LONG")).slice(
      0,
      -4,
    );
    expect(() => deidentify(cut)).toThrow(/cut short/);
  });
});
