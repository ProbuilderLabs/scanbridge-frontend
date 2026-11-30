import { describe, expect, it } from "vitest";
import { canonicalJson, hashCanonical } from "./canonical";

describe("canonicalJson", () => {
  it("writes canonical JSON with sorted keys and no spaces", () => {
    expect(canonicalJson({ b: [1, "x", null], a: true, skip: undefined })).toBe(
      '{"a":true,"b":[1,"x",null]}',
    );
    expect(() => canonicalJson({ n: Number.NaN })).toThrow();
  });

  it("hashes the canonical form, whatever the key order", async () => {
    const a = await hashCanonical({ a: 1, b: "two" });
    expect(a).toMatch(/^[0-9a-f]{64}$/);
    expect(await hashCanonical({ b: "two", a: 1 })).toBe(a);
  });
});
