import { describe, expect, it, vi } from "vitest";
import type { Me } from "@/lib/api/schemas";
import { WalletError } from "@/lib/wallet";
import type { WalletAdapter } from "@/lib/wallet/types";
import { ChallengeError } from "./challenge";
import { destinationFor } from "./destination";
import { clearSession, loadSession, saveSession } from "./session-store";
import { type SignInStep, signInWithWallet } from "./sign-in";

vi.mock("./challenge", async (importOriginal) => {
  const real = await importOriginal<typeof import("./challenge")>();
  return {
    ...real,
    inspectChallenge: vi.fn((xdr: string) => {
      if (xdr === "evil") throw new real.ChallengeError("could move funds");
      return {
        homeDomain: "scanbridge.app",
        expiresAt: new Date(Date.now() + 300_000),
        serverAccount: "GS",
      };
    }),
  };
});

const session = { token: "t", account: "GA", expiresAt: new Date(Date.now() + 3_600_000) };

describe("session store", () => {
  it("round trips and drops expired or broken sessions", () => {
    saveSession(session);
    expect(loadSession()).toEqual(session);
    expect(loadSession(localStorage, new Date(Date.now() + 7_200_000))).toBeNull();
    expect(localStorage.length).toBe(0);
    localStorage.setItem("scanbridge.session", "{bad");
    expect(loadSession()).toBeNull();
    saveSession(session);
    clearSession();
    expect(loadSession()).toBeNull();
  });
});

function fakeWallet(overrides: Partial<WalletAdapter> = {}): WalletAdapter {
  return {
    id: "freighter",
    name: "Fake",
    kind: "test",
    isAvailable: async () => true,
    connect: async () => "GA",
    signTransaction: async (xdr) => `signed:${xdr}`,
    ...overrides,
  };
}

describe("signInWithWallet", () => {
  const deps = (transaction = "challenge") => ({
    challenge: vi.fn(async () => ({ transaction, network_passphrase: "Test" })),
    signIn: vi.fn(async () => session),
    networkPassphrase: "Test",
  });

  it("connects, checks, signs and trades the challenge", async () => {
    const d = deps();
    const steps: SignInStep["step"][] = [];
    const result = await signInWithWallet(fakeWallet(), {
      ...d,
      onStep: (s) => steps.push(s.step),
    });
    expect(result).toBe(session);
    expect(d.challenge).toHaveBeenCalledWith("GA");
    expect(d.signIn).toHaveBeenCalledWith("signed:challenge");
    expect(steps).toEqual(["connect", "sign", "verify"]);
  });

  it("never asks the wallet to sign a bad challenge", async () => {
    const sign = vi.fn(async () => "x");
    await expect(
      signInWithWallet(fakeWallet({ signTransaction: sign }), deps("evil")),
    ).rejects.toBeInstanceOf(ChallengeError);
    expect(sign).not.toHaveBeenCalled();
  });

  it("refuses a challenge for another network", async () => {
    const d = { ...deps(), networkPassphrase: "Public" };
    await expect(signInWithWallet(fakeWallet(), d)).rejects.toThrow(/different network/);
  });

  it("passes on a declined signature", async () => {
    const wallet = fakeWallet({
      signTransaction: async () => {
        throw new WalletError("You declined the request in your wallet.", true);
      },
    });
    await expect(signInWithWallet(wallet, deps())).rejects.toMatchObject({ declined: true });
  });
});

describe("destinationFor", () => {
  const me = (facility: boolean, reader: boolean): Me =>
    ({
      account: "GA",
      facility: facility ? { status: "Active" } : null,
      reader: reader ? { status: "Active" } : null,
    }) as Me;

  it("prefers a safe next path", () => {
    expect(destinationFor(me(true, false), "/facility/cases/3")).toBe("/facility/cases/3");
    expect(destinationFor(me(true, false), "//evil.test")).toBe("/facility");
    expect(destinationFor(me(true, false), "https://evil.test")).toBe("/facility");
  });

  it("sends each role to its portal", () => {
    expect(destinationFor(me(false, true), null)).toBe("/reader");
    expect(destinationFor(me(false, false), null)).toBeNull();
  });
});
