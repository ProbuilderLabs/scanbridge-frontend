// @vitest-environment node
// The Stellar SDK checks Uint8Array by realm, which jsdom breaks.
import {
  Account,
  Keypair,
  scValToNative,
  type Transaction,
  TransactionBuilder,
  type xdr,
} from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import {
  claimArgs,
  claimCase,
  explainClaimError,
  explainReportError,
  setAvailability,
  submitReport,
  submitReportArgs,
} from "./reader";
import type { SendDeps } from "./send";

const PASSPHRASE = "Test SDF Network ; September 2015";
const reader = Keypair.random();

function deps(prepare?: () => Promise<never>) {
  const sent: Transaction[] = [];
  const d: SendDeps & { contractId: string } = {
    contractId: "CCGMK2WTKCU5NJB4X4UU6XI2KYLOTNDJCPKIXPDJV6GEQGOJJFBU5DSE",
    networkPassphrase: PASSPHRASE,
    server: {
      getAccount: async (a: string) => new Account(a, "7"),
      prepareTransaction: prepare ?? (async (tx: Transaction) => tx),
      sendTransaction: async (tx: Transaction) => {
        sent.push(tx);
        return { status: "PENDING", hash: "h" };
      },
      pollTransaction: async () => ({ status: "SUCCESS" }),
    } as unknown as SendDeps["server"],
    wallet: {
      signTransaction: vi.fn(async (x: string) => {
        const tx = TransactionBuilder.fromXDR(x, PASSPHRASE) as Transaction;
        tx.sign(reader);
        return tx.toXDR();
      }),
    },
  };
  return { d, sent };
}

const invoked = (tx: Transaction) => {
  const op = tx.operations[0] as unknown as {
    func: { invokeContract: { functionName: { bytes: Uint8Array } } };
  };
  return new TextDecoder().decode(op.func.invokeContract.functionName.bytes);
};

describe("claimCase", () => {
  it("calls claim with the reader and case id", async () => {
    const { d, sent } = deps();
    await expect(claimCase(reader.publicKey(), "1050", d)).resolves.toEqual({ hash: "h" });
    expect(sent).toHaveLength(1);
    expect(invoked(sent[0] as Transaction)).toBe("claim");
    expect(claimArgs(reader.publicKey(), "1050").map((a) => a.type)).toEqual([
      "scvAddress",
      "scvU64",
    ]);
    expect(() => claimArgs(reader.publicKey(), "abc")).toThrow();
  });

  it("explains a lost race before the wallet is asked", async () => {
    const { d } = deps(async () => Promise.reject(new Error("HostError: Error(Contract, #8)")));
    await expect(claimCase(reader.publicKey(), "1050", d)).rejects.toMatchObject({
      kind: "contract",
      message: "Another reader claimed this case first.",
    });
    expect(d.wallet.signTransaction).not.toHaveBeenCalled();
    expect(explainClaimError(null)).toBe("The contract refused the claim.");
  });
});

describe("setAvailability", () => {
  it("calls set_availability on the registry", async () => {
    const { d, sent } = deps();
    await setAvailability(reader.publicKey(), false, d);
    expect(invoked(sent[0] as Transaction)).toBe("set_availability");
  });

  it("explains an unregistered reader", async () => {
    const { d } = deps(async () => Promise.reject(new Error("Error(Contract, #3)")));
    await expect(setAvailability(reader.publicKey(), true, d)).rejects.toThrow(
      "not registered as a reader",
    );
  });
});

describe("submitReport", () => {
  const hash = "74b3ebace3ec3144f5f204a1d7351d42bd5618530a7bdb4cd87bc8915812e3f3";

  it("calls submit_report with the case id and the 32 byte hash", async () => {
    const { d, sent } = deps();
    await expect(submitReport(reader.publicKey(), "1050", hash, d)).resolves.toEqual({ hash: "h" });
    const tx = sent[0] as Transaction;
    expect(invoked(tx)).toBe("submit_report");
    expect(tx.source).toBe(reader.publicKey());
    const args = submitReportArgs("1050", hash);
    expect(args.map((a) => a.type)).toEqual(["scvU64", "scvBytes"]);
    expect(Buffer.from(scValToNative(args[1] as xdr.ScVal)).toString("hex")).toBe(hash);
  });

  it("refuses a malformed hash before building anything", () => {
    expect(() => submitReportArgs("1050", "ABC")).toThrow(/64 hex/);
    expect(() => submitReportArgs("x", hash)).toThrow(/case id/);
  });

  it("explains a missed deadline", async () => {
    const { d } = deps(async () => Promise.reject(new Error("Error(Contract, #9)")));
    await expect(submitReport(reader.publicKey(), "1050", hash, d)).rejects.toThrow(
      "The report deadline has passed",
    );
    expect(explainReportError(42)).toBe("The contract refused the report.");
  });
});
