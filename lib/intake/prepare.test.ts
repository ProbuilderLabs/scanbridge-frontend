import { describe, expect, it, vi } from "vitest";
import type { Painter } from "./image";
import { finalizeFile, type PreparedFile, prepareFile, readyToSend } from "./prepare";

const ascii = (s: string) => [...s].map((c) => c.charCodeAt(0));
const u16 = (n: number) => [n & 0xff, n >> 8];

function dicom(extra: number[] = []) {
  const syntax = ascii("1.2.840.10008.1.2.1\0");
  const meta = [...u16(2), ...u16(0x10), ...ascii("UI"), ...u16(syntax.length), ...syntax];
  const name = ascii("ADEBAYO^FOLA");
  const body = [...u16(0x10), ...u16(0x10), ...ascii("PN"), ...u16(name.length), ...name, ...extra];
  return new File(
    [new Uint8Array([...new Array(128).fill(0), ...ascii("DICM"), ...meta, ...body])],
    "a.dcm",
  );
}
const jpeg = new File(
  [new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 4, 0, 0, 0xff, 0xda])],
  "film.jpg",
);
const pdf = new File([new TextEncoder().encode("%PDF-1.7 ...")], "ecg.pdf");

describe("prepareFile", () => {
  it("cleans DICOM and says what it removed", async () => {
    const p = await prepareFile(dicom(), 1, "X-ray");
    expect(p).toMatchObject({
      kind: "dicom",
      problem: null,
      review: "clean",
      notes: ["1 patient field removed"],
    });
    expect(String.fromCharCode(...(p.dicom as Uint8Array))).not.toContain("ADEBAYO");
  });

  it("asks a person to confirm DICOM with text burned in", async () => {
    const burned = [...u16(0x28), ...u16(0x301), ...ascii("CS"), ...u16(4), ...ascii("YES ")];
    const p = await prepareFile(dicom(burned), 1, "X-ray");
    expect(p.review).toBe("confirm");
    expect(p.notes).toContain("The file says text is burned into the image");
  });

  it("sends photos to the painter and PDFs to a confirmation", async () => {
    expect(await prepareFile(jpeg, 1, "X-ray")).toMatchObject({ kind: "jpeg", review: "paint" });
    expect(await prepareFile(pdf, 2, "12 lead ECG")).toMatchObject({
      kind: "pdf",
      review: "confirm",
    });
  });

  it("explains files that cannot be sent", async () => {
    expect((await prepareFile(pdf, 1, "Chest and limb X-ray")).problem).toBe(
      "A PDF cannot be sent for a Chest and limb X-ray.",
    );
    const whole = new Uint8Array(await dicom().arrayBuffer());
    const broken = new File([whole.slice(0, -4)], "b.dcm");
    expect((await prepareFile(broken, 1, "X-ray")).problem).toMatch(
      /Cannot clean this DICOM safely/,
    );
  });
});

describe("finalizeFile", () => {
  it("sends cleaned DICOM bytes and repainted images", async () => {
    const d = await prepareFile(dicom(), 1, "X-ray");
    const out = await finalizeFile(d, []);
    expect(new Uint8Array(await out.arrayBuffer())).toEqual(d.dicom);

    const painter: Painter = {
      decode: async () => ({ width: 10, height: 10, source: {} as CanvasImageSource }),
      canvas: () => ({
        context: { drawImage: vi.fn(), fillRect: vi.fn(), fillStyle: "" },
        encode: async (type) => new Blob(["clean"], { type }),
      }),
    };
    const photo = await finalizeFile(await prepareFile(jpeg, 1, "X-ray"), [], painter);
    expect(photo.type).toBe("image/jpeg");
    expect(await photo.text()).toBe("clean");

    const p = await prepareFile(pdf, 2, "ECG");
    expect(await finalizeFile(p, [])).toBe(pdf);
  });

  it("refuses a file with a problem", async () => {
    await expect(finalizeFile(await prepareFile(pdf, 1, "X-ray"), [])).rejects.toThrow(
      /cannot be sent/,
    );
  });
});

describe("readyToSend", () => {
  const file = (over: Partial<PreparedFile>): PreparedFile =>
    ({ id: "a", review: "clean", problem: null, ...over }) as PreparedFile;

  it("waits for every check and refuses problems", () => {
    expect(readyToSend([], new Set())).toBe(false);
    expect(readyToSend([file({})], new Set())).toBe(true);
    expect(readyToSend([file({ review: "paint" })], new Set())).toBe(false);
    expect(readyToSend([file({ review: "paint" })], new Set(["a"]))).toBe(true);
    expect(readyToSend([file({ problem: "no" })], new Set(["a"]))).toBe(false);
  });
});
