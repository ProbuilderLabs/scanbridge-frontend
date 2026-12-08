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

  it("takes a token contract id and rejects anything else", () => {
    const id = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";
    expect(parsePublicEnv({ NEXT_PUBLIC_TOKEN_CONTRACT_ID: id })).toMatchObject({
      NEXT_PUBLIC_TOKEN_CONTRACT_ID: id,
    });
    expect(() => parsePublicEnv({ NEXT_PUBLIC_TOKEN_CONTRACT_ID: "USDC" })).toThrow();
  });
});
