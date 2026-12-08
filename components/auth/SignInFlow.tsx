"use client";

import { type ReactNode, useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import type { Me, Session } from "@/lib/api/schemas";
import type { ChallengeInfo } from "@/lib/auth/challenge";
import { destinationFor } from "@/lib/auth/destination";
import type { SignInStep } from "@/lib/auth/sign-in";
import { cx } from "@/lib/cx";
import { formatRemaining, shortAddress } from "@/lib/format";
import type { WalletAdapter } from "@/lib/wallet/types";

type View =
  | { name: "choose"; error?: string }
  | { name: "connect"; wallet: WalletAdapter }
  | { name: "sign"; wallet: WalletAdapter; account: string; challenge: ChallengeInfo }
  | { name: "verify"; wallet: WalletAdapter; account: string }
  | { name: "done" };

const STEPS = ["Choose wallet", "Sign request", "Signed in"];
const stepIndex = (v: View) => (v.name === "choose" ? 0 : v.name === "done" ? 2 : 1);

export interface SignInFlowProps {
  wallets: readonly WalletAdapter[];
  run(wallet: WalletAdapter, onStep: (s: SignInStep) => void): Promise<Session>;
  /** The signed in account's records, once known. */
  me: Me | undefined;
  meError: boolean;
  next: string | null;
  alreadySignedIn: boolean;
  onSignOut(): void;
}

export function SignInFlow({
  wallets,
  run,
  me,
  meError,
  next,
  alreadySignedIn,
  onSignOut,
}: SignInFlowProps) {
  const [view, setView] = useState<View>(alreadySignedIn ? { name: "done" } : { name: "choose" });
  const [available, setAvailable] = useState<Record<string, boolean>>({});

  useEffect(() => {
    if (alreadySignedIn) setView({ name: "done" });
  }, [alreadySignedIn]);

  useEffect(() => {
    let live = true;
    for (const w of wallets) {
      w.isAvailable().then((ok) => live && setAvailable((a) => ({ ...a, [w.id]: ok })));
    }
    return () => {
      live = false;
    };
  }, [wallets]);

  async function start(wallet: WalletAdapter) {
    setView({ name: "connect", wallet });
    try {
      await run(wallet, (s) => {
        if (s.step === "sign")
          setView({ name: "sign", wallet, account: s.account, challenge: s.challenge });
        if (s.step === "verify") setView({ name: "verify", wallet, account: s.account });
      });
      setView({ name: "done" });
    } catch (error) {
      setView({
        name: "choose",
        error: error instanceof Error ? error.message : "Sign in failed.",
      });
    }
  }

  const current = stepIndex(view);
  return (
    <div className="w-full max-w-[460px]">
      <ol className="mb-7 flex gap-2" aria-label="Sign in progress">
        {STEPS.map((label, i) => (
          <li
            key={label}
            className="flex flex-1 flex-col gap-2"
            aria-current={i === current ? "step" : undefined}
          >
            <span
              className={cx("h-1 rounded-full", i <= current ? "bg-teal-700" : "bg-slate-200")}
            />
            <span
              className={cx(
                "text-[13px] font-semibold",
                i <= current ? "text-slate-900" : "text-slate-500",
              )}
            >
              {label}
            </span>
          </li>
        ))}
      </ol>

      {view.name === "choose" && (
        <>
          <h1 className="text-[28px] font-bold tracking-tight">Sign in</h1>
          <p className="mt-2 text-slate-600">
            Choose the wallet that holds your ScanBridge account.
          </p>
          {view.error && (
            <p
              role="alert"
              className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              {view.error}
            </p>
          )}
          <ul className="mt-6 flex flex-col gap-2.5">
            {wallets.map((w) => {
              const missing = available[w.id] === false;
              const checking = available[w.id] === undefined;
              return (
                <li key={w.id}>
                  {missing && w.installUrl ? (
                    <a
                      href={w.installUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="flex min-h-15 items-center gap-3.5 rounded-xl border border-dashed border-slate-300 bg-white px-4 py-3"
                    >
                      <WalletIcon wallet={w} />
                      <span className="flex flex-1 flex-col">
                        <span className="font-semibold">{w.name}</span>
                        <span className="text-[13px] text-slate-600">
                          Not installed. Get it here
                        </span>
                      </span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => start(w)}
                      disabled={checking}
                      className="flex min-h-15 w-full items-center gap-3.5 rounded-xl border border-slate-300 bg-white px-4 py-3 text-left hover:border-teal-700 hover:bg-teal-50 disabled:cursor-wait disabled:opacity-70"
                    >
                      <WalletIcon wallet={w} />
                      <span className="flex flex-1 flex-col">
                        <span className="font-semibold">{w.name}</span>
                        <span className="text-[13px] text-slate-600">
                          {checking ? "Checking…" : w.kind}
                        </span>
                      </span>
                      <svg width="18" height="18" viewBox="0 0 18 18" aria-hidden="true">
                        <path
                          d="M7 4l5 5-5 5"
                          stroke="#64748b"
                          strokeWidth="2"
                          fill="none"
                          strokeLinecap="round"
                        />
                      </svg>
                    </button>
                  )}
                </li>
              );
            })}
          </ul>
          <p className="mt-5 rounded-xl border border-dashed border-slate-300 p-4 text-sm text-slate-600">
            No wallet yet? <strong className="text-slate-900">Passkey accounts</strong> arrive in a
            later milestone: one tap with your phone&apos;s fingerprint, no seed phrase.
          </p>
        </>
      )}

      {view.name === "connect" && (
        <Waiting
          title={`Open ${view.wallet.name}`}
          text="Allow ScanBridge to see your account address."
        />
      )}

      {view.name === "sign" && (
        <>
          <h1 className="text-[28px] font-bold tracking-tight">Approve in {view.wallet.name}</h1>
          <p className="mt-2 text-slate-600">
            Your wallet shows a sign in request. Check it matches before you approve.
          </p>
          <dl className="mt-6 flex flex-col rounded-xl border border-slate-200 bg-white px-4">
            <Row label="Service" value={view.challenge.homeDomain} />
            <Row label="Account" value={shortAddress(view.account)} />
            <Row label="Moves funds" value="No" plain />
            <Row label="Expires" value={<Countdown until={view.challenge.expiresAt} />} last />
          </dl>
          <Button className="mt-6 w-full" size="lg" busy>
            Waiting for your signature
          </Button>
        </>
      )}

      {view.name === "verify" && (
        <Waiting title="Checking your signature" text="This takes a second." />
      )}

      {view.name === "done" && (
        <SignedIn me={me} meError={meError} next={next} onSignOut={onSignOut} />
      )}
    </div>
  );
}

function SignedIn({
  me,
  meError,
  next,
  onSignOut,
}: Pick<SignInFlowProps, "me" | "meError" | "next" | "onSignOut">) {
  if (meError) {
    return (
      <>
        <h1 className="text-[28px] font-bold tracking-tight">You&apos;re signed in</h1>
        <p role="alert" className="mt-4 text-slate-600">
          We could not load your records. Try again in a moment.
        </p>
      </>
    );
  }
  if (!me) return <Waiting title="You're signed in" text="Looking up your records." />;

  const destination = destinationFor(me, next);
  const record = me.facility ?? me.reader;
  return (
    <>
      <h1 className="text-[28px] font-bold tracking-tight">You&apos;re signed in</h1>
      {record ? (
        <>
          <p className="mt-2 text-slate-600">
            We found a {me.facility ? "facility" : "specialist"} record for this account.
          </p>
          <div className="mt-6 flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {me.facility
                  ? (me.facility.name ?? "Facility")
                  : (me.reader?.displayName ?? "Specialist")}
              </p>
              <p className="mt-0.5 font-mono text-[13px] text-slate-600">
                {shortAddress(me.account)}
              </p>
            </div>
            <Badge
              tone={
                record.status === "Active" ? "green" : record.status === "Pending" ? "amber" : "red"
              }
            >
              {record.status}
            </Badge>
          </div>
          {destination ? (
            <ButtonLink href={destination} size="lg" className="mt-6 w-full">
              {me.facility ? "Go to your cases" : "Go to your queue"}
            </ButtonLink>
          ) : (
            <>
              <p className="mt-6 text-slate-600">
                Your record is {record.status.toLowerCase()}. You can use ScanBridge once a verifier
                approves it.
              </p>
              <ButtonLink href="/register" variant="secondary" size="lg" className="mt-4 w-full">
                See where it stands
              </ButtonLink>
            </>
          )}
        </>
      ) : (
        <>
          <p className="mt-4 text-slate-600">
            This account is not registered as a facility or a specialist yet. Register your
            facility, or apply to read as a specialist.
          </p>
          <ButtonLink href="/register" size="lg" className="mt-6 w-full">
            Set up this account
          </ButtonLink>
        </>
      )}
      <p className="mt-4 text-center text-sm text-slate-600">
        Session lasts 8 hours on this device.{" "}
        <button
          type="button"
          onClick={onSignOut}
          className="font-semibold text-teal-700 hover:underline"
        >
          Use another account
        </button>
      </p>
    </>
  );
}

function Waiting({ title, text }: { title: string; text: string }) {
  return (
    <div aria-live="polite">
      <h1 className="text-[28px] font-bold tracking-tight">{title}</h1>
      <p className="mt-2 flex items-center gap-3 text-slate-600">
        <span
          aria-hidden="true"
          className="size-4 animate-spin rounded-full border-2 border-teal-700 border-t-transparent"
        />
        {text}
      </p>
    </div>
  );
}

function Row({
  label,
  value,
  plain,
  last,
}: {
  label: string;
  value: ReactNode;
  plain?: boolean;
  last?: boolean;
}) {
  return (
    <div className={cx("flex justify-between gap-4 py-3", !last && "border-b border-slate-100")}>
      <dt className="text-sm text-slate-600">{label}</dt>
      <dd className={cx("text-sm", plain ? "font-semibold" : "font-mono")}>{value}</dd>
    </div>
  );
}

function Countdown({ until }: { until: Date }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return <>{formatRemaining(until.getTime() - now)}</>;
}

const TINTS: Record<string, string> = { freighter: "bg-indigo-700", albedo: "bg-sky-700" };

function WalletIcon({ wallet }: { wallet: WalletAdapter }) {
  return (
    <span
      aria-hidden="true"
      className={cx(
        "flex size-9 items-center justify-center rounded-lg font-bold text-white",
        TINTS[wallet.id] ?? "bg-slate-700",
      )}
    >
      {wallet.name[0]}
    </span>
  );
}
