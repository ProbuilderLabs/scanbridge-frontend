// @vitest-environment node
// The Stellar SDK checks Uint8Array by realm, which jsdom breaks.
import { Keypair, nativeToScVal, type rpc, type Transaction } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import { tokenBalance } from "./balance";

const ACCOUNT = Keypair.random().publicKey();
const TOKEN = "CBIELTK6YBZJU5UP2WWQEUCYKLPU6AUNZ2BQ4WWFEIE3USCIHMXQDAMA";

function deps(answer: () => Promise<unknown>) {
  const simulateTransaction = vi.fn((_tx: Transaction) => answer());
  return {
    simulateTransaction,
    deps: {
      server: { simulateTransaction } as unknown as Pick<rpc.Server, "simulateTransaction">,
      networkPassphrase: "Test SDF Network ; September 2015",
      contractId: TOKEN,
    },
  };
}

describe("tokenBalance", () => {
  it("simulates balance for the account and returns the amount", async () => {
    const t = deps(async () => ({
      id: "1",
      latestLedger: 1,
      events: [],
      _parsed: true,
      transactionData: {},
      minResourceFee: "0",
      result: { auth: [], retval: nativeToScVal(4_120_000_000n, { type: "i128" }) },
    }));
    expect(await tokenBalance(ACCOUNT, t.deps)).toBe(4_120_000_000n);
    const tx = t.simulateTransaction.mock.calls[0]?.[0] as unknown as Transaction;
    expect(tx.source).toBe(ACCOUNT);
    expect(tx.operations[0]).toMatchObject({ type: "invokeHostFunction" });
  });

  it("returns null when the account has no trustline", async () => {
    const t = deps(async () => ({
      id: "1",
      latestLedger: 1,
      events: [],
      _parsed: true,
      error: "HostError: Error(Contract, #13)",
    }));
    expect(await tokenBalance(ACCOUNT, t.deps)).toBeNull();
  });

  it("explains other failures and an unreachable network", async () => {
    const failed = deps(async () => ({
      id: "1",
      latestLedger: 1,
      events: [],
      _parsed: true,
      error: "boom",
    }));
    await expect(tokenBalance(ACCOUNT, failed.deps)).rejects.toMatchObject({ kind: "failed" });
    const offline = deps(async () => {
      throw new TypeError("fetch failed");
    });
    await expect(tokenBalance(ACCOUNT, offline.deps)).rejects.toMatchObject({ kind: "network" });
  });
});
