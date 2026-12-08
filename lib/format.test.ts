import { describe, expect, it } from "vitest";
import {
  formatDay,
  formatDayTime,
  formatDuration,
  formatRemaining,
  formatUsdc,
  parseUsdc,
  readerShare,
  shortAddress,
} from "./format";

describe("formatUsdc", () => {
  it("shows two decimals and groups thousands", () => {
    expect(formatUsdc("250000000")).toBe("25.00");
    expect(formatUsdc(225_000_000n)).toBe("22.50");
    expect(formatUsdc("12345000000000")).toBe("1,234,500.00");
    expect(formatUsdc("0")).toBe("0.00");
  });

  it("keeps significant extra decimals", () => {
    expect(formatUsdc("1")).toBe("0.0000001");
    expect(formatUsdc("12345")).toBe("0.0012345");
  });

  it("handles negatives", () => {
    expect(formatUsdc(-25_000_000n)).toBe("-2.50");
  });
});

describe("parseUsdc", () => {
  it("parses whole and fractional amounts", () => {
    expect(parseUsdc("25")).toBe(250_000_000n);
    expect(parseUsdc(" 25.5 ")).toBe(255_000_000n);
    expect(parseUsdc("0.0000001")).toBe(1n);
  });

  it("rejects bad input", () => {
    for (const bad of ["", "abc", "1.12345678", "-1", "1,000"]) {
      expect(() => parseUsdc(bad)).toThrow();
    }
  });
});

describe("readerShare", () => {
  it("takes the fee in basis points", () => {
    expect(readerShare(250_000_000n, 1000)).toBe(225_000_000n);
    expect(readerShare(1n, 1000)).toBe(1n);
  });
});

describe("shortAddress", () => {
  it("keeps the ends", () => {
    expect(shortAddress("GBRUACPGRKXJ53YHICZU46BLUOLSL6MKXBYRH2NWWZRKQGCVF72IZIRT")).toBe(
      "GBRU…ZIRT",
    );
    expect(shortAddress("short")).toBe("short");
  });
});

describe("formatRemaining", () => {
  const s = 1000;
  const m = 60 * s;
  const h = 60 * m;
  it("picks the unit by size", () => {
    expect(formatRemaining(47 * h + 30 * m)).toBe("1 d 23 h");
    expect(formatRemaining(2 * h + 41 * m)).toBe("2 h 41 m");
    expect(formatRemaining(2 * h + 5 * m)).toBe("2 h 05 m");
    expect(formatRemaining(11 * m + 42 * s)).toBe("11:42");
    expect(formatRemaining(5 * s)).toBe("0:05");
  });

  it("stops at zero", () => {
    expect(formatRemaining(0)).toBe("0:00");
    expect(formatRemaining(-5000)).toBe("0:00");
  });
});

describe("formatDuration", () => {
  it("rounds to a readable unit", () => {
    expect(formatDuration(20)).toBe("1 min");
    expect(formatDuration(38 * 60)).toBe("38 min");
    expect(formatDuration(2.5 * 3600)).toBe("2.5 h");
    expect(formatDuration(3 * 86_400)).toBe("3 d");
  });
});

describe("formatDay and formatDayTime", () => {
  it("writes short day and time without the year", () => {
    expect(formatDay(new Date("2026-12-02T12:00:00Z"))).toBe("2 Dec");
    expect(formatDayTime(new Date(2026, 11, 2, 14, 2))).toBe("2 Dec, 14:02");
  });
});
