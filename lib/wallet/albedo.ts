import { type WalletAdapter, walletError } from "./types";

const albedo = async () => (await import("@albedo-link/intent")).default;

// Albedo names the public networks; anything else is given as the passphrase.
function albedoNetwork(passphrase: string): string {
  if (passphrase === "Test SDF Network ; September 2015") return "testnet";
  if (passphrase === "Public Global Stellar Network ; September 2015") return "public";
  return passphrase;
}

export const albedoAdapter: WalletAdapter = {
  id: "albedo",
  name: "Albedo",
  kind: "Web wallet, no install",

  async isAvailable() {
    return typeof window !== "undefined";
  },

  async connect() {
    try {
      const { pubkey } = await (await albedo()).publicKey({});
      return pubkey;
    } catch (error) {
      throw walletError(error, "Albedo gave no account");
    }
  },

  async signTransaction(xdr, { networkPassphrase, address }) {
    try {
      const result = await (await albedo()).tx({
        xdr,
        pubkey: address,
        network: albedoNetwork(networkPassphrase),
      });
      return result.signed_envelope_xdr;
    } catch (error) {
      throw walletError(error, "Albedo did not sign");
    }
  },
};
