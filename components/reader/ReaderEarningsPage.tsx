"use client";

import { useMemo } from "react";
import type { Me } from "@/lib/api/schemas";
import { tokenBalance } from "@/lib/chain/balance";
import { rpcServer } from "@/lib/chain/server";
import { network } from "@/lib/network";
import { EarningsScreen } from "./EarningsScreen";

export function ReaderEarningsPage({ me }: { me: Me }) {
  const balance = useMemo(() => {
    const contractId = network.tokenContractId;
    if (!contractId) return null;
    return () =>
      tokenBalance(me.account, {
        server: rpcServer(),
        networkPassphrase: network.passphrase,
        contractId,
      });
  }, [me.account]);
  return <EarningsScreen account={me.account} reader={me.reader} balance={balance} />;
}
