// @vitest-environment node
// The Stellar SDK checks Uint8Array by realm, which jsdom breaks.
import {
  Account,
  Asset,
  Keypair,
  Networks,
  Operation,
  TransactionBuilder,
  WebAuth,
} from "@stellar/stellar-sdk";
import { describe, expect, it } from "vitest";
import { ChallengeError, inspectChallenge } from "./challenge";

const server = Keypair.random();
const wallet = Keypair.random();
const challenge = () =>
  WebAuth.buildChallengeTx(
    server,
    wallet.publicKey(),
    "scanbridge.app",
    300,
    Networks.TESTNET,
    "api.scanbridge.app",
  );
const opts = { networkPassphrase: Networks.TESTNET, account: wallet.publicKey() };

describe("inspectChallenge", () => {
  it("accepts a real challenge and reads its domain and expiry", () => {
    const info = inspectChallenge(challenge(), { ...opts, serverAccount: server.publicKey() });
    expect(info.homeDomain).toBe("scanbridge.app");
    expect(info.serverAccount).toBe(server.publicKey());
    expect(info.expiresAt.getTime()).toBeGreaterThan(Date.now() + 240_000);
  });

  it("refuses challenges from another server or for another account", () => {
    expect(() =>
      inspectChallenge(challenge(), { ...opts, serverAccount: Keypair.random().publicKey() }),
    ).toThrow(/did not come from ScanBridge/);
    expect(() =>
      inspectChallenge(challenge(), { ...opts, account: Keypair.random().publicKey() }),
    ).toThrow(/different account/);
  });

  it("refuses an expired challenge", () => {
    const later = new Date(Date.now() + 10 * 60_000);
    expect(() => inspectChallenge(challenge(), { ...opts, now: later })).toThrow(/expired/);
  });

  it("refuses a transaction that could move funds", () => {
    const payment = new TransactionBuilder(new Account(server.publicKey(), "41"), {
      fee: "100",
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(
        Operation.payment({
          destination: server.publicKey(),
          asset: Asset.native(),
          amount: "100",
          source: wallet.publicKey(),
        }),
      )
      .setTimeout(300)
      .build()
      .toXDR();
    expect(() => inspectChallenge(payment, opts)).toThrow(ChallengeError);

    const sneaky = new TransactionBuilder(new Account(server.publicKey(), "-1"), {
      fee: "100",
      networkPassphrase: Networks.TESTNET,
    })
      .addOperation(
        Operation.manageData({
          name: "scanbridge.app auth",
          value: "x",
          source: wallet.publicKey(),
        }),
      )
      .addOperation(
        Operation.payment({
          destination: server.publicKey(),
          asset: Asset.native(),
          amount: "100",
          source: wallet.publicKey(),
        }),
      )
      .setTimeout(300)
      .build()
      .toXDR();
    expect(() => inspectChallenge(sneaky, opts)).toThrow(/more than sign in data/);
  });

  it("refuses garbage", () => {
    expect(() => inspectChallenge("nope", opts)).toThrow(/could not be read/);
  });
});
