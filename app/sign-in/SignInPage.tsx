"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useCallback, useEffect } from "react";
import { SignInFlow } from "@/components/auth/SignInFlow";
import { api } from "@/lib/api/endpoints";
import { useAuth, useMe } from "@/lib/auth/AuthProvider";
import { destinationFor } from "@/lib/auth/destination";
import { type SignInStep, signInWithWallet } from "@/lib/auth/sign-in";
import { publicEnv } from "@/lib/env";
import { network } from "@/lib/network";
import { WALLETS, type WalletAdapter } from "@/lib/wallet";
import { rememberWallet } from "@/lib/wallet/last-used";

export function SignInPage() {
  const router = useRouter();
  const next = useSearchParams().get("next");
  const { status, setSession, signOut } = useAuth();
  const me = useMe();

  const run = useCallback(
    async (wallet: WalletAdapter, onStep: (s: SignInStep) => void) => {
      const session = await signInWithWallet(wallet, {
        challenge: api.challenge,
        signIn: api.signIn,
        networkPassphrase: network.passphrase,
        serverAccount: publicEnv.NEXT_PUBLIC_AUTH_SIGNING_KEY,
        onStep,
      });
      setSession(session);
      rememberWallet(wallet.id);
      return session;
    },
    [setSession],
  );

  // Coming back from a protected page: go straight on once the record is known.
  useEffect(() => {
    if (next && me.data) {
      const destination = destinationFor(me.data, next);
      if (destination) router.replace(destination);
    }
  }, [next, me.data, router]);

  return (
    <SignInFlow
      wallets={WALLETS}
      run={run}
      me={me.data}
      meError={me.isError}
      next={next}
      alreadySignedIn={status === "signed-in"}
      onSignOut={signOut}
    />
  );
}
