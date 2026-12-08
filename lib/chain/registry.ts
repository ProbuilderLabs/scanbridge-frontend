// A new facility or specialist registers its own wallet in the registry. The
// record starts Pending; a verifier approves it afterwards.
import { nativeToScVal, xdr } from "@stellar/stellar-sdk";
import type { Profile } from "@/lib/onboarding/profile";
import { type SendDeps, sendWithWallet } from "./send";

const ALREADY_REGISTERED = 2;

function bytes32(hex: string): xdr.ScVal {
  if (!/^[0-9a-f]{64}$/.test(hex)) throw new Error("profile hash must be 64 hex characters");
  return xdr.ScVal.scvBytes(Buffer.from(hex, "hex"));
}

export function registerArgs(account: string, profile: Profile, hash: string): xdr.ScVal[] {
  const address = nativeToScVal(account, { type: "address" });
  if (profile.role === "facility") {
    return [address, bytes32(hash), nativeToScVal(profile.country, { type: "symbol" })];
  }
  // Report encryption to the reader is not used yet, so its key is all zeros.
  return [address, bytes32("0".repeat(64)), bytes32(hash)];
}

export function registerMethod(profile: Profile) {
  return profile.role === "facility" ? "register_facility" : "register_reader";
}

/**
 * Registers the account with its profile hash. An account that already has
 * a record of this kind is not an error: it means an earlier attempt landed.
 */
export async function register(
  account: string,
  profile: Profile,
  hash: string,
  deps: SendDeps & { contractId: string },
): Promise<{ hash: string | null; alreadyRegistered: boolean }> {
  let already = false;
  try {
    const sent = await sendWithWallet(
      {
        source: account,
        contractId: deps.contractId,
        method: registerMethod(profile),
        args: registerArgs(account, profile, hash),
        explain: (code) => {
          already = code === ALREADY_REGISTERED;
          return "The registry refused the registration.";
        },
      },
      deps,
    );
    return { hash: sent.hash, alreadyRegistered: false };
  } catch (error) {
    if (already) return { hash: null, alreadyRegistered: true };
    throw error;
  }
}
