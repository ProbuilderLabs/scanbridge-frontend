import { type WalletAdapter, walletError } from "./types";

// The package touches window, so it is loaded only when used.
const freighter = () => import("@stellar/freighter-api");

export const freighterAdapter: WalletAdapter = {
  id: "freighter",
  name: "Freighter",
  kind: "Browser extension",
  installUrl: "https://www.freighter.app",

  async isAvailable() {
    try {
      const { isConnected } = await freighter();
      return (await isConnected()).isConnected;
    } catch {
      return false;
    }
  },

  async connect() {
    const { requestAccess } = await freighter();
    const result = await requestAccess();
    if (result.error || !result.address)
      throw walletError(result.error, "Freighter gave no account");
    return result.address;
  },

  async signTransaction(xdr, { networkPassphrase, address }) {
    const { signTransaction } = await freighter();
    const result = await signTransaction(xdr, { networkPassphrase, address });
    if (result.error || !result.signedTxXdr)
      throw walletError(result.error, "Freighter did not sign");
    return result.signedTxXdr;
  },
};
