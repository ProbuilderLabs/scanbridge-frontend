// Reads a token balance by simulating the token's `balance` call: no
// signature and no fee, so it works for any address.
import {
  Account,
  BASE_FEE,
  Contract,
  nativeToScVal,
  rpc,
  scValToNative,
  TransactionBuilder,
} from "@stellar/stellar-sdk";
import { ChainError, contractErrorCode } from "./send";

const TRUSTLINE_MISSING = 13;

export interface BalanceDeps {
  server: Pick<rpc.Server, "simulateTransaction">;
  networkPassphrase: string;
  contractId: string;
}

/**
 * The balance in the token's smallest unit, or null when the account has no
 * trustline for it (a classic asset such as USDC cannot be received then).
 */
export async function tokenBalance(account: string, deps: BalanceDeps): Promise<bigint | null> {
  // Simulation does not check the source's sequence number, so none is fetched.
  const tx = new TransactionBuilder(new Account(account, "0"), {
    fee: BASE_FEE,
    networkPassphrase: deps.networkPassphrase,
  })
    .addOperation(
      new Contract(deps.contractId).call("balance", nativeToScVal(account, { type: "address" })),
    )
    .setTimeout(30)
    .build();

  let sim: rpc.Api.SimulateTransactionResponse;
  try {
    sim = await deps.server.simulateTransaction(tx);
  } catch {
    throw new ChainError("network", "The network could not be reached to read your balance.");
  }
  if (rpc.Api.isSimulationError(sim)) {
    // The Stellar Asset Contract's TrustlineMissingError.
    if (contractErrorCode(sim.error) === TRUSTLINE_MISSING) return null;
    throw new ChainError("failed", "Your balance could not be read.");
  }
  const value = sim.result?.retval;
  if (!value) throw new ChainError("failed", "Your balance could not be read.");
  return BigInt(scValToNative(value));
}
