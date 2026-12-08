import { describe, expect, it } from "vitest";
import { WalletError, walletError } from "./types";

describe("walletError", () => {
  it("recognises a declined request", () => {
    const error = walletError({ code: -4, message: "User declined access" }, "x");
    expect(error).toBeInstanceOf(WalletError);
    expect(error.declined).toBe(true);
    expect(error.message).toBe("You declined the request in your wallet.");
  });

  it("keeps other messages and falls back when there is none", () => {
    expect(walletError("Network mismatch", "x").message).toBe("Network mismatch");
    expect(walletError(undefined, "Freighter gave no account").message).toBe(
      "Freighter gave no account",
    );
  });
});
