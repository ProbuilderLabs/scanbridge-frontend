import { describe, expect, it } from "vitest";
import { parsePublicEnv } from "./env";

describe("public env", () => {
  it("falls back to local defaults", () => {
    expect(parsePublicEnv({})).toEqual({
      NEXT_PUBLIC_API_URL: "http://localhost:8787",
      NEXT_PUBLIC_STELLAR_NETWORK: "testnet",
    });
  });

  it("rejects unknown networks", () => {
    expect(() => parsePublicEnv({ NEXT_PUBLIC_STELLAR_NETWORK: "mainnet" })).toThrow();
  });
});
