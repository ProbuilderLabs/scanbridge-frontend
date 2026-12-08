// @vitest-environment node
// The Stellar SDK checks Uint8Array by realm, which jsdom breaks.
import {
  Account,
  Keypair,
  nativeToScVal,
  scValToNative,
  type Transaction,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import { WalletError } from "@/lib/wallet/types";
import {
  ChainError,
  explainOpenCaseError,
  type OpenCaseDeps,
  openCase,
  openCaseArgs,
} from "./open-case";

const PASSPHRASE = "Test SDF Network ; September 2015";
const CONTRACT = "CCGMK2WTKCU5NJB4X4UU6XI2KYLOTNDJCPKIXPDJV6GEQGOJJFBU5DSE";
const facility = Keypair.random();

const input = {
  facility: facility.publicKey(),
  modality: 1,
  jurisdiction: "NG",
  urgency: "Stat" as const,
  price: 250_000_000n,
  studyHash: "ab".repeat(32),
  claimWindow: 3600,
  reportWindow: 3600,
};

function deps(over: Partial<OpenCaseDeps["server"]> = {}, wallet?: OpenCaseDeps["wallet"]) {
  const steps: string[] = [];
  const server = {
    getAccount: vi.fn(async (a: string) => new Account(a, "41")),
    prepareTransaction: vi.fn(async (tx: Transaction) => tx),
    sendTransaction: vi.fn(async () => ({ status: "PENDING", hash: "h1" })),
    pollTransaction: vi.fn(async () => ({
      status: "SUCCESS",
      returnValue: nativeToScVal(1051n, { type: "u64" }),
    })),
    ...over,
  };
  const signer = wallet ?? {
    signTransaction: vi.fn(async (x: string) => {
      const tx = TransactionBuilder.fromXDR(x, PASSPHRASE) as Transaction;
      tx.sign(facility);
      return tx.toXDR();
    }),
  };
  return {
    steps,
    server,
    signer,
    deps: {
      server: server as unknown as OpenCaseDeps["server"],
      wallet: signer,
      networkPassphrase: PASSPHRASE,
      contractId: CONTRACT,
      onStep: (s: string) => steps.push(s),
    },
  };
}

describe("openCaseArgs", () => {
  it("encodes each argument as the contract expects", () => {
    const args = openCaseArgs(input);
    expect(args.map((a) => a.type)).toEqual([
      "scvAddress",
      "scvU32",
      "scvSymbol",
      "scvVec",
      "scvI128",
      "scvBytes",
      "scvU64",
      "scvU64",
    ]);
    expect(scValToNative(args[3] as never)).toEqual(["Stat"]);
    expect(scValToNative(args[4] as never)).toBe(250_000_000n);
    expect(() => openCaseArgs({ ...input, studyHash: "xyz" })).toThrow(/64 hex/);
  });
});

describe("openCase", () => {
  it("signs with the wallet, sends and returns the new case id", async () => {
    const t = deps();
    await expect(openCase(input, t.deps)).resolves.toEqual({ caseId: "1051", hash: "h1" });
    expect(t.steps).toEqual(["prepare", "sign", "submit", "confirm"]);
    expect(t.signer.signTransaction).toHaveBeenCalledWith(expect.any(String), {
      networkPassphrase: PASSPHRASE,
      address: facility.publicKey(),
    });
    const sent = vi.mocked(t.server.sendTransaction).mock.calls[0]?.[0] as unknown as Transaction;
    expect(sent.signatures).toHaveLength(1);
    expect(sent.operations[0]).toMatchObject({ type: "invokeHostFunction" });
  });

  it("explains contract refusals before asking for a signature", async () => {
    const t = deps({
      prepareTransaction: vi.fn(async () => {
        throw new Error("HostError: Error(Contract, #10)");
      }),
    });
    await expect(openCase(input, t.deps)).rejects.toMatchObject({
      kind: "contract",
      message: "Your wallet does not hold enough USDC for this price.",
    });
    expect(t.signer.signTransaction).not.toHaveBeenCalled();
  });

  it("tells a declined signature apart from a broken wallet", async () => {
    const declined = deps(
      {},
      { signTransaction: vi.fn(async () => Promise.reject(new WalletError("no", true))) },
    );
    await expect(openCase(input, declined.deps)).rejects.toMatchObject({ kind: "declined" });
    expect(declined.server.sendTransaction).not.toHaveBeenCalled();
  });

  it("reports a missing account, a refused send and a slow network", async () => {
    const missing = deps({ getAccount: vi.fn(async () => Promise.reject(new Error("404"))) });
    await expect(openCase(input, missing.deps)).rejects.toMatchObject({ kind: "no_account" });

    const refused = deps({
      sendTransaction: vi.fn(async () => ({ status: "ERROR", hash: "h" })),
    } as never);
    await expect(openCase(input, refused.deps)).rejects.toMatchObject({ kind: "failed" });

    const slow = deps({ pollTransaction: vi.fn(async () => ({ status: "NOT_FOUND" })) } as never);
    const error = await openCase(input, slow.deps).catch((e: ChainError) => e);
    expect(error).toBeInstanceOf(ChainError);
    expect(error).toMatchObject({ kind: "timeout" });
    expect((error as Error).message).toContain("h1");
  });

  it("falls back to a general message for codes open_case cannot hit", () => {
    expect(explainOpenCaseError("Error(Contract, #8)")).toBe(
      "The contract refused to open the case.",
    );
    expect(explainOpenCaseError("Error(Contract, #5)")).toMatch(/not an active facility/);
  });
});

describe("tiers", () => {
  it("states windows in hours", async () => {
    const { formatWindow, TIERS } = await import("./tiers");
    expect(formatWindow(TIERS.Routine.claimWindow)).toBe("24 h");
    expect(formatWindow(TIERS.Stat.reportWindow)).toBe("1 h");
  });
});
