// @vitest-environment node
// The Stellar SDK checks Uint8Array by realm, which jsdom breaks.
import {
  Account,
  Keypair,
  scValToNative,
  type Transaction,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";
import type { Profile } from "@/lib/onboarding/profile";
import { register, registerArgs } from "./registry";
import type { SendDeps } from "./send";

const PASSPHRASE = "Test SDF Network ; September 2015";
const me = Keypair.random();
const HASH = "127aa27500a58ebc02f05fe6d8a5ceae0aee375e5186d3090266285d6bb396e1";

const facility: Profile = { role: "facility", name: "Lagos Harbour", country: "NG" };
const reader: Profile = {
  role: "reader",
  displayName: "Dr Adaeze Okafor",
  country: "NG",
  licenceNumber: "MDCN/R/12345",
  modalities: 3,
  timezone: "Africa/Lagos",
};

function deps(prepare?: () => Promise<never>) {
  const sent: Transaction[] = [];
  const d: SendDeps & { contractId: string } = {
    contractId: "CBGYJ4IZRCXSBH37LJGBG5SCCXYIUEZ2DSOG3YYSZNLOZIGSSEB5VXSW",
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
        tx.sign(me);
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

describe("registerArgs", () => {
  it("sends a facility's profile hash and country", () => {
    const args = registerArgs(me.publicKey(), facility, HASH);
    expect(args.map((a) => a.type)).toEqual(["scvAddress", "scvBytes", "scvSymbol"]);
    expect(Buffer.from(scValToNative(args[1] as never)).toString("hex")).toBe(HASH);
    expect(scValToNative(args[2] as never)).toBe("NG");
  });

  it("sends a reader's empty encryption key, then the profile hash", () => {
    const args = registerArgs(me.publicKey(), reader, HASH);
    expect(args.map((a) => a.type)).toEqual(["scvAddress", "scvBytes", "scvBytes"]);
    expect(Buffer.from(scValToNative(args[1] as never)).toString("hex")).toBe("0".repeat(64));
    expect(Buffer.from(scValToNative(args[2] as never)).toString("hex")).toBe(HASH);
    expect(() => registerArgs(me.publicKey(), reader, "abc")).toThrow(/64 hex/);
  });
});

describe("register", () => {
  it("calls the right method for each role", async () => {
    const { d, sent } = deps();
    await expect(register(me.publicKey(), facility, HASH, d)).resolves.toEqual({
      hash: "h",
      alreadyRegistered: false,
    });
    await register(me.publicKey(), reader, HASH, d);
    expect(sent.map(invoked)).toEqual(["register_facility", "register_reader"]);
    expect(sent[0]?.source).toBe(me.publicKey());
  });

  it("treats an existing record as an earlier attempt that landed", async () => {
    const { d } = deps(async () => Promise.reject(new Error("Error(Contract, #2)")));
    await expect(register(me.publicKey(), facility, HASH, d)).resolves.toEqual({
      hash: null,
      alreadyRegistered: true,
    });
    expect(d.wallet.signTransaction).not.toHaveBeenCalled();
  });

  it("passes other refusals on", async () => {
    const { d } = deps(async () => Promise.reject(new Error("Error(Contract, #1)")));
    await expect(register(me.publicKey(), facility, HASH, d)).rejects.toMatchObject({
      kind: "contract",
      message: "The registry refused the registration.",
    });
  });
});
