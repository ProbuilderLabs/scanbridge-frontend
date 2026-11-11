import { rpc } from "@stellar/stellar-sdk";
import { network } from "@/lib/network";

let server: rpc.Server | null = null;

/** One RPC client for the app; the local network serves plain HTTP. */
export function rpcServer(): rpc.Server {
  server ??= new rpc.Server(network.rpcUrl, { allowHttp: network.name === "local" });
  return server;
}
