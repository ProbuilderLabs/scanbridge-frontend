// USDC is a classic Stellar asset: an account must add a trustline before it
// can hold any. Facilities need it to pay for reads, readers to be paid.
import { Asset, Operation } from "@stellar/stellar-sdk";
import { type SendDeps, sendOperation } from "./send";

export function usdcAsset(issuer: string): Asset {
  return new Asset("USDC", issuer);
}

/** Adds the USDC trustline. It locks 0.5 XLM of the account's balance as a reserve. */
export async function addUsdcTrustline(
  account: string,
  deps: SendDeps & { issuer: string },
): Promise<{ hash: string }> {
  const { hash } = await sendOperation(
    {
      source: account,
      operation: Operation.changeTrust({ asset: usdcAsset(deps.issuer) }),
      contract: false,
      explain: () => "The network refused the trustline.",
    },
    deps,
  );
  return { hash };
}
