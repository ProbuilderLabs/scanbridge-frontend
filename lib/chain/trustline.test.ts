// @vitest-environment node
// The Stellar SDK checks Uint8Array by realm, which jsdom breaks.
import { Account, Keypair, type Transaction, TransactionBuilder } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import type { SendDeps } from "./send";
import { addUsdcTrustline } from "./trustline";

const PASSPHRASE = "Test SDF Network ; September 2015";
const ISSUER = "GBBD47IF6LWK7P7MDEVSCWR7DPUWV3NY3DTQEVFL4NAT4AQH3ZLLFLA5";
const me = Keypair.random();

describe("addUsdcTrustline", () => {
  it("signs one change trust for USDC without simulating it", async () => {
    const sent: Transaction[] = [];
    const prepareTransaction = vi.fn();
    const deps: SendDeps & { issuer: string } = {
      issuer: ISSUER,
      networkPassphrase: PASSPHRASE,
      server: {
        getAccount: async (a: string) => new Account(a, "7"),
        prepareTransaction,
        sendTransaction: async (tx: Transaction) => {
          sent.push(tx);
          return { status: "PENDING", hash: "h" };
        },
        pollTransaction: async () => ({ status: "SUCCESS" }),
      } as unknown as SendDeps["server"],
      wallet: {
        signTransaction: async (x: string) => {
          const tx = TransactionBuilder.fromXDR(x, PASSPHRASE) as Transaction;
          tx.sign(me);
          return tx.toXDR();
        },
      },
    };

    await expect(addUsdcTrustline(me.publicKey(), deps)).resolves.toEqual({ hash: "h" });
    expect(prepareTransaction).not.toHaveBeenCalled();
    const op = sent[0]?.operations[0];
    expect(op).toMatchObject({ type: "changeTrust" });
    const line = (op as { line: { code: string; issuer: string } }).line;
    expect([line.code, line.issuer]).toEqual(["USDC", ISSUER]);
  });
});
