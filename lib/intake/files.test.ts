import { describe, expect, it } from "vitest";
import { checkFile, describeProblem, formatBytes, LIMITS, roomFor, sniff } from "./files";

const dicom = () => {
  const b = new Uint8Array(132);
  b.set([0x44, 0x49, 0x43, 0x4d], 128);
  return b;
};
const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0]);
const pdf = new TextEncoder().encode("%PDF-1.7");

describe("sniff", () => {
  it("recognises kinds by content", () => {
    expect(sniff(dicom())).toBe("dicom");
    expect(sniff(jpeg)).toBe("jpeg");
    expect(sniff(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBe("png");
    expect(sniff(pdf)).toBe("pdf");
    expect(sniff(new TextEncoder().encode("hello"))).toBeNull();
  });
});

describe("checkFile", () => {
  it("accepts what each modality takes", () => {
    expect(checkFile(10, dicom(), 1)).toEqual({ kind: "dicom", problem: null });
    expect(checkFile(10, pdf, 2)).toEqual({ kind: "pdf", problem: null });
  });

  it("refuses empty, unknown, oversized and wrong files", () => {
    expect(checkFile(0, jpeg, 1).problem).toEqual({ code: "empty" });
    expect(checkFile(5, new Uint8Array([1, 2]), 1).problem).toEqual({ code: "unknown_kind" });
    expect(checkFile(LIMITS.maxFileBytes + 1, jpeg, 1).problem).toEqual({ code: "too_large" });
    expect(checkFile(10, pdf, 1).problem).toEqual({ code: "wrong_kind", kind: "pdf" });
  });

  it("explains each problem in plain words", () => {
    expect(describeProblem({ code: "wrong_kind", kind: "pdf" }, "Chest and limb X-ray")).toBe(
      "A PDF cannot be sent for a Chest and limb X-ray.",
    );
    expect(describeProblem({ code: "too_large" }, "x")).toBe("Larger than 100.0 MB.");
  });
});

describe("sizes", () => {
  it("formats bytes and counts the room left", () => {
    expect(formatBytes(6.2 * 1024 * 1024)).toBe("6.2 MB");
    expect(formatBytes(820 * 1024)).toBe("820 KB");
    expect(formatBytes(10)).toBe("1 KB");
    expect(roomFor(48)).toBe(2);
    expect(roomFor(60)).toBe(0);
  });
});
