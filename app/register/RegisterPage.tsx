"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRouter } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import { type RegisterActions, RegisterFlow } from "@/components/onboarding/RegisterFlow";
import { Button } from "@/components/ui/Button";
import { api } from "@/lib/api/endpoints";
import { keys } from "@/lib/api/keys";
import { useAuth, useMe } from "@/lib/auth/AuthProvider";
import { tokenBalance } from "@/lib/chain/balance";
import { setAvailability } from "@/lib/chain/reader";
import { register } from "@/lib/chain/registry";
import { rpcServer } from "@/lib/chain/server";
import { addUsdcTrustline } from "@/lib/chain/trustline";
import { network } from "@/lib/network";
import {
  clearPendingProfile,
  loadPendingProfile,
  profileHash,
  savePendingProfile,
} from "@/lib/onboarding/profile";
import { type WalletAdapter, walletById } from "@/lib/wallet";
import { lastWallet } from "@/lib/wallet/last-used";

const FAUCET = "https://faucet.circle.com";

export function RegisterPage() {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { status, session, signOut } = useAuth();
  const me = useMe();
  const info = useQuery({
    queryKey: keys.onboardingInfo,
    queryFn: ({ signal }) => api.onboardingInfo(signal),
  });
  // The wallet the account signed in with; storage is only readable in the browser.
  const [wallet, setWallet] = useState<WalletAdapter | null>(null);
  useEffect(() => setWallet(walletById(lastWallet() ?? "freighter")), []);

  useEffect(() => {
    if (status === "signed-out") router.replace("/sign-in?next=/register");
  }, [status, router]);

  const account = session?.account ?? null;
  const token = session?.token ?? null;
  const pending = useMemo(() => (account ? loadPendingProfile(account) : null), [account]);

  const actions = useMemo<RegisterActions | null>(() => {
    const registry = network.registryContractId;
    if (!account || !token || !registry || !wallet) return null;
    const base = { server: rpcServer(), wallet, networkPassphrase: network.passphrase };
    const refreshMe = () => void queryClient.invalidateQueries({ queryKey: keys.me(account) });
    return {
      async register(profile, onStep) {
        const hash = await profileHash(profile);
        savePendingProfile(account, profile);
        await register(account, profile, hash, { ...base, contractId: registry, onStep });
      },
      async submit(profile) {
        const result = await api.submitOnboarding(token, profile);
        clearPendingProfile(account);
        refreshMe();
        return result;
      },
      refreshMe,
      async hasUsdc() {
        const contractId = network.tokenContractId;
        if (!contractId) return true;
        const balance = await tokenBalance(account, {
          server: rpcServer(),
          networkPassphrase: network.passphrase,
          contractId,
        });
        return balance !== null;
      },
      async addUsdc(onStep) {
        if (!network.usdcIssuer) throw new Error("No USDC issuer is set for this network.");
        await addUsdcTrustline(account, { ...base, issuer: network.usdcIssuer, onStep });
        void queryClient.invalidateQueries({ queryKey: keys.usdcBalance(account) });
      },
      async goAvailable(onStep) {
        await setAvailability(account, true, { ...base, contractId: registry, onStep });
      },
    };
  }, [account, token, wallet, queryClient]);

  if (!network.registryContractId) {
    return (
      <p className="max-w-md text-slate-600">
        No registry contract is set for the {network.name} network. Set
        NEXT_PUBLIC_REGISTRY_CONTRACT_ID and reload.
      </p>
    );
  }
  if (me.isError || info.isError) {
    return (
      <div className="max-w-md" role="alert">
        <h1 className="text-2xl font-bold">We could not load your account</h1>
        <p className="mt-3 text-slate-600">Check your connection and try again.</p>
        <Button
          className="mt-5"
          onClick={() => {
            void me.refetch();
            void info.refetch();
          }}
        >
          Try again
        </Button>
      </div>
    );
  }
  if (!me.data || !info.data || !actions || !account || !wallet) {
    return (
      <p role="status" className="flex items-center gap-3 text-slate-600">
        <span
          aria-hidden="true"
          className="size-5 animate-spin rounded-full border-2 border-teal-700 border-t-transparent"
        />
        Loading your account
      </p>
    );
  }
  return (
    <RegisterFlow
      key={account}
      account={account}
      me={me.data}
      pending={pending}
      autoApprove={info.data.autoApprove}
      walletName={wallet.name}
      registryId={network.registryContractId}
      faucetUrl={network.name === "testnet" ? FAUCET : null}
      actions={actions}
      onSignOut={signOut}
    />
  );
}
