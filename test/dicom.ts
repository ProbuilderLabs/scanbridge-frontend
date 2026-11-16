// A tiny DICOM writer, just enough to build test files.

const pad = (s: string, fill = " ") => (s.length % 2 ? s + fill : s);
export const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
export const u16 = (n: number) => [n & 0xff, (n >> 8) & 0xff];
export const u32 = (n: number) => [n & 0xff, (n >> 8) & 0xff, (n >> 16) & 0xff, (n >>> 24) & 0xff];
const LONG = new Set(["OB", "OW", "SQ", "UN", "UT"]);

export function explicit(
  group: number,
  element: number,
  vr: string,
  value: number[] | string,
): number[] {
  const data = typeof value === "string" ? ascii(pad(value, vr === "UI" ? "\0" : " ")) : value;
  const head = [...u16(group), ...u16(element), ...ascii(vr)];
  return LONG.has(vr)
    ? [...head, 0, 0, ...u32(data.length), ...data]
    : [...head, ...u16(data.length), ...data];
}

export function implicit(group: number, element: number, value: number[] | string): number[] {
  const data = typeof value === "string" ? ascii(pad(value)) : value;
  return [...u16(group), ...u16(element), ...u32(data.length), ...data];
}

export function dicomFile(syntax: string, body: number[]): Uint8Array {
  const meta = explicit(0x0002, 0x0010, "UI", syntax);
  const group = explicit(0x0002, 0x0000, "UL", u32(meta.length));
  return new Uint8Array([...new Array(128).fill(0), ...ascii("DICM"), ...group, ...meta, ...body]);
}
