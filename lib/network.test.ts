import { describe, expect, it } from "vitest";
import { explorerTxUrl, network } from "./network";

const HASH = "200258b27ff143cd55ac1f3c22082b26db2a2f8f84d13976d81b54a34e418967";

describe("network", () => {
  it("defaults to the testnet contracts and USDC", () => {
    expect(network.name).toBe("testnet");
    expect(network.tokenContractId).toBe(
      "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA",
    );
  });

  it("links transactions on the explorer, and only real hashes", () => {
    expect(explorerTxUrl(HASH)).toBe(`https://stellar.expert/explorer/testnet/tx/${HASH}`);
    expect(explorerTxUrl("not-a-hash")).toBeNull();
    expect(explorerTxUrl(HASH, null)).toBeNull();
  });
});
