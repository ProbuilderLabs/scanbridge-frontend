"use client";

import { type FormEvent, type ReactNode, useEffect, useState } from "react";
import { Badge } from "@/components/ui/Badge";
import { Button, ButtonLink } from "@/components/ui/Button";
import type { Me } from "@/lib/api/schemas";
import type { SendStep } from "@/lib/chain/send";
import { cx } from "@/lib/cx";
import { shortAddress } from "@/lib/format";
import { MODALITIES } from "@/lib/modalities";
import {
  buildProfile,
  COUNTRIES,
  defaultTimeZone,
  type Profile,
  TIME_ZONES,
} from "@/lib/onboarding/profile";

type Role = Profile["role"];

export interface RegisterActions {
  /** Registers the account onchain with the profile's hash. */
  register(profile: Profile, onStep: (step: SendStep) => void): Promise<unknown>;
  /** Sends the profile to the API, which approves it on the testnet demo. */
  submit(profile: Profile): Promise<{ status: string }>;
  /** Reloads the account's records. */
  refreshMe(): void;
  /** Whether the account can hold USDC yet. */
  hasUsdc(): Promise<boolean>;
  addUsdc(onStep: (step: SendStep) => void): Promise<unknown>;
  goAvailable(onStep: (step: SendStep) => void): Promise<unknown>;
}

export interface RegisterFlowProps {
  account: string;
  me: Me;
  /** A profile registered earlier on this device that the API has not taken yet. */
  pending: Profile | null;
  autoApprove: boolean;
  walletName: string;
  registryId: string;
  faucetUrl: string | null;
  actions: RegisterActions;
  onSignOut(): void;
}

type View =
  | { name: "choose" }
  | { name: "details"; role: Role }
  | { name: "sign"; profile: Profile; step?: SendStep; error?: string }
  | { name: "approving"; profile: Profile; submitted: boolean; error?: string }
  | { name: "waiting"; role: Role }
  | { name: "done"; role: Role };

const STEPS = ["Choose role", "Details", "Sign", "Approved"];
const BAR: Record<View["name"], number> = {
  choose: 0,
  details: 1,
  sign: 2,
  approving: 3,
  waiting: 3,
  done: 3,
};

const record = (me: Me, role: Role) => (role === "facility" ? me.facility : me.reader);

/** Where someone lands: their finished record, an unfinished sign up, or the start. */
export function initialView(me: Me, pending: Profile | null): View {
  if (me.facility?.status === "Active") return { name: "done", role: "facility" };
  if (me.reader?.status === "Active") return { name: "done", role: "reader" };
  // Only once the registration is known to have landed; a refused or
  // abandoned signature leaves a profile behind that must not be sent.
  if (pending && record(me, pending.role)) {
    return { name: "approving", profile: pending, submitted: false };
  }
  if (me.facility) return { name: "waiting", role: "facility" };
  if (me.reader) return { name: "waiting", role: "reader" };
  return { name: "choose" };
}

function messageOf(error: unknown, fallback: string) {
  return error instanceof Error && error.message ? error.message : fallback;
}

const SUBMIT_ERRORS: Record<string, string> = {
  mismatch:
    "These details do not match the ones this wallet registered. Go back and enter them exactly as before.",
  not_registered: "The registration is not on the network yet. Try again in a few seconds.",
  suspended: "This record is suspended. Contact ScanBridge.",
};

export function RegisterFlow(props: RegisterFlowProps) {
  const { me, pending, actions } = props;
  const [view, setView] = useState<View>(() => initialView(me, pending));

  async function submit(profile: Profile) {
    setView({ name: "approving", profile, submitted: false });
    try {
      const { status } = await actions.submit(profile);
      if (status === "Active") setView({ name: "approving", profile, submitted: true });
      else setView({ name: "waiting", role: profile.role });
    } catch (error) {
      const code = (error as { code?: string }).code ?? "";
      setView({
        name: "approving",
        profile,
        submitted: false,
        error: SUBMIT_ERRORS[code] ?? messageOf(error, "ScanBridge could not take your details."),
      });
    }
  }

  async function sign(profile: Profile) {
    setView({ name: "sign", profile });
    try {
      await actions.register(profile, (step) => setView({ name: "sign", profile, step }));
    } catch (error) {
      setView({ name: "sign", profile, error: messageOf(error, "The registration failed.") });
      return;
    }
    await submit(profile);
  }

  // A sign up left half way on this device finishes on its own.
  // biome-ignore lint/correctness/useExhaustiveDependencies: runs once, on arrival
  useEffect(() => {
    if (view.name === "approving" && !view.submitted && !view.error) void submit(view.profile);
  }, []);

  // Wait for the indexer to see the approval, then show the finished record.
  const role = view.name === "approving" && view.submitted ? view.profile.role : null;
  const active = role !== null && record(me, role)?.status === "Active";
  useEffect(() => {
    if (!role) return;
    if (active) {
      setView({ name: "done", role });
      return;
    }
    const timer = setInterval(actions.refreshMe, 2000);
    return () => clearInterval(timer);
  }, [role, active, actions]);

  return (
    <div className="w-full max-w-[460px]">
      <ol className="mb-7 flex gap-2" aria-label="Sign up progress">
        {STEPS.map((label, i) => (
          <li
            key={label}
            className="flex flex-1 flex-col gap-2"
            aria-current={i === BAR[view.name] ? "step" : undefined}
          >
            <span
              className={cx(
                "h-1 rounded-full",
                i <= BAR[view.name] ? "bg-teal-700" : "bg-slate-200",
              )}
            />
            <span
              className={cx(
                "text-[13px] font-semibold",
                i <= BAR[view.name] ? "text-slate-900" : "text-slate-500",
              )}
            >
              {label}
            </span>
          </li>
        ))}
      </ol>

      {view.name === "choose" && (
        <ChooseRole
          account={props.account}
          onPick={(r) => setView({ name: "details", role: r })}
          onSignOut={props.onSignOut}
        />
      )}
      {view.name === "details" && (
        <DetailsForm
          role={view.role}
          onBack={() => setView({ name: "choose" })}
          onDone={(profile) => void sign(profile)}
        />
      )}
      {view.name === "sign" && (
        <SignStep
          view={view}
          walletName={props.walletName}
          registryId={props.registryId}
          onRetry={() => void sign(view.profile)}
          onBack={() => setView({ name: "details", role: view.profile.role })}
        />
      )}
      {view.name === "approving" && (
        <Approving
          view={view}
          autoApprove={props.autoApprove}
          onRetry={() => void submit(view.profile)}
          onBack={() => setView({ name: "details", role: view.profile.role })}
        />
      )}
      {view.name === "waiting" && (
        <Waiting
          role={view.role}
          me={me}
          autoApprove={props.autoApprove}
          onFinish={() => setView({ name: "details", role: view.role })}
          onSignOut={props.onSignOut}
        />
      )}
      {view.name === "done" && (
        <Done role={view.role} me={me} faucetUrl={props.faucetUrl} actions={actions} />
      )}
    </div>
  );
}

function ChooseRole({
  account,
  onPick,
  onSignOut,
}: {
  account: string;
  onPick(role: Role): void;
  onSignOut(): void;
}) {
  const choices: { role: Role; title: string; text: string }[] = [
    {
      role: "facility",
      title: "Register a facility",
      text: "Send X-rays and ECGs for a specialist read. You pay per read in USDC, held in escrow until the report arrives.",
    },
    {
      role: "reader",
      title: "Apply as a specialist",
      text: "Radiologists and cardiologists read cases from the queue and are paid in USDC when the report is accepted.",
    },
  ];
  return (
    <>
      <h1 className="text-[28px] font-bold tracking-tight">Set up this account</h1>
      <p className="mt-2 text-slate-600">
        You&apos;re signed in as <span className="font-mono">{shortAddress(account)}</span>. It
        isn&apos;t registered yet. How will you use ScanBridge?
      </p>
      <ul className="mt-6 flex flex-col gap-3">
        {choices.map((c) => (
          <li key={c.role}>
            <button
              type="button"
              onClick={() => onPick(c.role)}
              className="flex w-full flex-col gap-1 rounded-xl border border-slate-300 bg-white p-4 text-left hover:border-teal-700 hover:bg-teal-50"
            >
              <span className="font-semibold">{c.title}</span>
              <span className="text-sm text-slate-600">{c.text}</span>
            </button>
          </li>
        ))}
      </ul>
      <p className="mt-5 text-center text-sm text-slate-600">
        Wrong wallet?{" "}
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

const LIVE = MODALITIES.filter((m) => m.phase === "mvp");

function DetailsForm({
  role,
  onBack,
  onDone,
}: {
  role: Role;
  onBack(): void;
  onDone(profile: Profile): void;
}) {
  const facility = role === "facility";
  const [name, setName] = useState("");
  const [country, setCountry] = useState<string>("NG");
  const [licence, setLicence] = useState("");
  const [modalities, setModalities] = useState(0);
  const [timezone, setTimezone] = useState(defaultTimeZone);
  const [problems, setProblems] = useState<Record<string, string>>({});
  const zones = TIME_ZONES.includes(timezone as never) ? TIME_ZONES : [timezone, ...TIME_ZONES];

  function onSubmit(event: FormEvent) {
    event.preventDefault();
    const result = buildProfile(
      facility
        ? { role, name, country }
        : {
            role,
            displayName: name,
            country,
            licenceNumber: licence,
            modalities,
            timezone,
          },
    );
    if ("problems" in result) setProblems(result.problems);
    else onDone(result.profile);
  }

  const nameField = facility ? "name" : "displayName";
  return (
    <form onSubmit={onSubmit} noValidate>
      <h1 className="text-[28px] font-bold tracking-tight">
        {facility ? "Your facility" : "Your practice"}
      </h1>
      <p className="mt-2 text-slate-600">
        {facility
          ? "Specialists see the country on each case. The name shows on your own screens and reports."
          : "A verifier checks your licence before cases reach you."}
      </p>
      <div className="mt-6 flex flex-col gap-4">
        <Field
          label={facility ? "Facility name" : "Name facilities see"}
          problem={problems[nameField]}
        >
          {(id, describedBy) => (
            <input
              id={id}
              aria-describedby={describedBy}
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete={facility ? "organization" : "name"}
              className={INPUT}
            />
          )}
        </Field>
        <Field
          label={facility ? "Country" : "Licensed in"}
          hint={facility ? "Cases you open are read by specialists licensed here." : undefined}
          problem={problems.country}
        >
          {(id, describedBy) => (
            <select
              id={id}
              aria-describedby={describedBy}
              value={country}
              onChange={(e) => setCountry(e.target.value)}
              className={INPUT}
            >
              {COUNTRIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name}
                </option>
              ))}
            </select>
          )}
        </Field>
        {!facility && (
          <>
            <Field
              label="Licence number"
              hint="Kept private. Only its fingerprint is stored onchain."
              problem={problems.licenceNumber}
            >
              {(id, describedBy) => (
                <input
                  id={id}
                  aria-describedby={describedBy}
                  value={licence}
                  onChange={(e) => setLicence(e.target.value)}
                  autoComplete="off"
                  className={INPUT}
                />
              )}
            </Field>
            <fieldset aria-describedby={problems.modalities ? "modalities-problem" : undefined}>
              <legend className="text-sm font-semibold">What you read</legend>
              <div className="mt-1.5 flex flex-col gap-2">
                {LIVE.map((m) => (
                  <label
                    key={m.key}
                    className="flex min-h-11 items-center gap-2.5 rounded-lg border border-slate-300 bg-white px-3.5"
                  >
                    <input
                      type="checkbox"
                      checked={(modalities & m.flag) !== 0}
                      onChange={(e) =>
                        setModalities((v) => (e.target.checked ? v | m.flag : v & ~m.flag))
                      }
                      className="size-4 accent-teal-700"
                    />
                    {m.label}
                  </label>
                ))}
              </div>
              {problems.modalities && (
                <p id="modalities-problem" className="mt-1.5 text-sm text-red-700">
                  {problems.modalities}
                </p>
              )}
            </fieldset>
            <Field
              label="Your time zone"
              hint="Shown next to your availability switch."
              problem={problems.timezone}
            >
              {(id, describedBy) => (
                <select
                  id={id}
                  aria-describedby={describedBy}
                  value={timezone}
                  onChange={(e) => setTimezone(e.target.value)}
                  className={INPUT}
                >
                  {zones.map((z) => (
                    <option key={z} value={z}>
                      {z.replace("_", " ")}
                    </option>
                  ))}
                </select>
              )}
            </Field>
          </>
        )}
      </div>
      <Button type="submit" size="lg" className="mt-7 w-full">
        Continue to sign
      </Button>
      <Button variant="ghost" className="mt-2 w-full" onClick={onBack}>
        Back
      </Button>
    </form>
  );
}

const INPUT =
  "min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-[15px] font-normal text-slate-900";

function Field({
  label,
  hint,
  problem,
  children,
}: {
  label: string;
  hint?: string | undefined;
  problem?: string | undefined;
  children: (id: string, describedBy: string | undefined) => ReactNode;
}) {
  const id = `field-${label.toLowerCase().replaceAll(" ", "-")}`;
  const described = [hint && `${id}-hint`, problem && `${id}-problem`].filter(Boolean).join(" ");
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {children(id, described || undefined)}
      {hint && (
        <p id={`${id}-hint`} className="text-[13px] text-slate-500">
          {hint}
        </p>
      )}
      {problem && (
        <p id={`${id}-problem`} className="text-sm text-red-700">
          {problem}
        </p>
      )}
    </div>
  );
}

const STEP_TEXT: Record<SendStep, string> = {
  prepare: "Preparing the registration",
  sign: "Waiting for your signature",
  submit: "Recording it onchain",
  confirm: "Recording it onchain",
};

function SignStep({
  view,
  walletName,
  registryId,
  onRetry,
  onBack,
}: {
  view: Extract<View, { name: "sign" }>;
  walletName: string;
  registryId: string;
  onRetry(): void;
  onBack(): void;
}) {
  const method = view.profile.role === "facility" ? "register_facility" : "register_reader";
  return (
    <>
      <h1 className="text-[28px] font-bold tracking-tight">Approve in {walletName}</h1>
      <p className="mt-2 text-slate-600">
        Your wallet shows the registration. Check it matches before you approve.
      </p>
      <dl className="mt-6 flex flex-col rounded-xl border border-slate-200 bg-white px-4">
        <Row label="Contract" value={`Registry ${shortAddress(registryId)}`} />
        <Row label="Action" value={method} />
        <Row label="Moves funds" value="No" plain />
        <Row label="Network fee" value="about 0.01 XLM" plain last />
      </dl>
      {view.error ? (
        <>
          <p
            role="alert"
            className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            {view.error}
          </p>
          <Button size="lg" className="mt-5 w-full" onClick={onRetry}>
            Try again
          </Button>
          <Button variant="ghost" className="mt-2 w-full" onClick={onBack}>
            Back
          </Button>
        </>
      ) : (
        <Button size="lg" className="mt-6 w-full" busy>
          {STEP_TEXT[view.step ?? "prepare"]}
        </Button>
      )}
    </>
  );
}

function Approving({
  view,
  autoApprove,
  onRetry,
  onBack,
}: {
  view: Extract<View, { name: "approving" }>;
  autoApprove: boolean;
  onRetry(): void;
  onBack(): void;
}) {
  const facility = view.profile.role === "facility";
  const rows: { label: string; state: "done" | "active" | "waiting" }[] = [
    { label: "Registration recorded onchain", state: "done" },
    {
      label: autoApprove ? "Approved by the testnet verifier" : "Sent for approval",
      state: view.submitted ? "done" : view.error ? "waiting" : "active",
    },
    { label: "Setting up your screens", state: view.submitted ? "active" : "waiting" },
  ];
  return (
    <>
      <h1 className="text-[28px] font-bold tracking-tight">Getting you approved</h1>
      {autoApprove && (
        <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <strong>Testnet demo.</strong> New accounts are approved automatically so you can try
          ScanBridge now. On mainnet a verifier checks the{" "}
          {facility ? "facility licence" : "medical licence"} first, and this step waits for them.
        </p>
      )}
      <ol className="mt-6 flex flex-col gap-3" aria-live="polite">
        {rows.map((r) => (
          <li key={r.label} className="flex items-center gap-3">
            <span
              aria-hidden="true"
              className={cx(
                "flex size-6 items-center justify-center rounded-full text-xs font-bold text-white",
                r.state === "done" ? "bg-teal-700" : "bg-slate-300",
                r.state === "active" && "animate-pulse",
              )}
            >
              {r.state === "done" ? "✓" : "…"}
            </span>
            <span className={r.state === "waiting" ? "text-slate-500" : "text-slate-900"}>
              {r.label}
              <span className="sr-only">
                {r.state === "done" ? ", done" : r.state === "active" ? ", in progress" : ""}
              </span>
            </span>
          </li>
        ))}
      </ol>
      {view.error && (
        <>
          <p
            role="alert"
            className="mt-5 rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
          >
            {view.error}
          </p>
          <Button size="lg" className="mt-5 w-full" onClick={onRetry}>
            Try again
          </Button>
          <Button variant="ghost" className="mt-2 w-full" onClick={onBack}>
            Edit details
          </Button>
        </>
      )}
    </>
  );
}

function Waiting({
  role,
  me,
  autoApprove,
  onFinish,
  onSignOut,
}: {
  role: Role;
  me: Me;
  autoApprove: boolean;
  onFinish(): void;
  onSignOut(): void;
}) {
  const status = record(me, role)?.status ?? "Pending";
  // On the demo a registration started on another device can finish here:
  // the same details hash to the same profile hash.
  if (autoApprove && status === "Pending") {
    return (
      <>
        <h1 className="text-[28px] font-bold tracking-tight">Finish setting up</h1>
        <p className="mt-2 text-slate-600">
          This wallet is registered, but ScanBridge does not have its details yet. Enter them
          exactly as you did when you registered.
        </p>
        <Button size="lg" className="mt-6 w-full" onClick={onFinish}>
          Enter your details
        </Button>
      </>
    );
  }
  return (
    <>
      <h1 className="text-[28px] font-bold tracking-tight">Registration received</h1>
      <p className="mt-2 text-slate-600">
        Your {role === "facility" ? "facility" : "specialist"} record is {status.toLowerCase()}.{" "}
        {status === "Suspended"
          ? "Contact ScanBridge to find out why."
          : "A verifier checks it before you can use ScanBridge. You can close this page and sign in again later."}
      </p>
      <p className="mt-6 text-center text-sm text-slate-600">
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

function initials(name: string) {
  return name
    .split(/\s+/)
    .filter((w) => /^[A-Za-z]/.test(w) && w !== "Dr")
    .slice(0, 2)
    .map((w) => w[0]?.toUpperCase())
    .join("");
}

function Done({
  role,
  me,
  faucetUrl,
  actions,
}: {
  role: Role;
  me: Me;
  faucetUrl: string | null;
  actions: RegisterActions;
}) {
  const facility = role === "facility";
  const name = (facility ? me.facility?.name : me.reader?.displayName) ?? "";
  const detail = facility
    ? `Facility · ${me.facility?.country ?? ""}`
    : LIVE.filter((m) => (me.reader?.modalities ?? 0) & m.flag)
        .map((m) => m.key.replace("XRAY", "X-ray"))
        .join(", ");

  const [usdc, setUsdc] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    actions.hasUsdc().then(
      (has) => live && setUsdc(has),
      () => live && setUsdc(null),
    );
    return () => {
      live = false;
    };
  }, [actions]);

  return (
    <>
      <h1 className="text-[28px] font-bold tracking-tight">
        {facility ? "You're registered" : "You're approved"}
      </h1>
      <div className="mt-6 flex items-center gap-3.5 rounded-xl border border-slate-200 bg-white p-4">
        <span
          aria-hidden="true"
          className="flex size-10 shrink-0 items-center justify-center rounded-lg bg-teal-700 font-bold text-white"
        >
          {initials(name) || "?"}
        </span>
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{name || (facility ? "Facility" : "Specialist")}</p>
          <p className="mt-0.5 text-[13px] text-slate-600">
            <span className="font-mono">{shortAddress(me.account)}</span> · {detail}
          </p>
        </div>
        <Badge tone="green">Active</Badge>
      </div>

      <h2 className="mt-7 font-semibold">
        {facility ? "Before your first case" : "Before your first read"}
      </h2>
      {facility && (
        <p className="mt-1 text-sm text-slate-600">
          Reads are paid in USDC. Your wallet needs to accept it, then hold some.
        </p>
      )}
      <ul className="mt-3 flex flex-col gap-2.5">
        <Task
          title="Accept USDC"
          text={
            facility
              ? "One signature. Locks 0.5 XLM as a reserve."
              : "So payouts can reach you. One signature."
          }
          done={usdc === true}
          action="Add USDC"
          run={async (onStep) => {
            await actions.addUsdc(onStep);
            setUsdc(true);
          }}
        />
        {facility && faucetUrl && (
          <li className="flex items-center gap-3 rounded-xl border border-slate-200 bg-white p-4">
            <div className="min-w-0 flex-1">
              <p className="font-semibold">Get testnet USDC</p>
              <p className="text-sm text-slate-600">
                Free from Circle&apos;s faucet. Choose Stellar testnet.
              </p>
            </div>
            <a
              href={faucetUrl}
              target="_blank"
              rel="noreferrer"
              className="shrink-0 text-sm font-semibold text-teal-700 hover:underline"
            >
              Open faucet ↗
            </a>
          </li>
        )}
        {!facility && (
          <Task
            title="Take new cases"
            text="You're off until you switch this on. One signature."
            done={me.reader?.available === true}
            action="Go available"
            run={async (onStep) => {
              await actions.goAvailable(onStep);
              actions.refreshMe();
            }}
          />
        )}
      </ul>
      <ButtonLink href={facility ? "/facility" : "/reader"} size="lg" className="mt-7 w-full">
        {facility ? "Go to your cases" : "Go to your queue"}
      </ButtonLink>
    </>
  );
}

function Task({
  title,
  text,
  done,
  action,
  run,
}: {
  title: string;
  text: string;
  done: boolean;
  action: string;
  run(onStep: (step: SendStep) => void): Promise<void>;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [finished, setFinished] = useState(false);

  async function start() {
    setBusy(true);
    setError(null);
    try {
      await run(() => {});
      setFinished(true);
    } catch (e) {
      setError(messageOf(e, "That did not work. Try again."));
    } finally {
      setBusy(false);
    }
  }

  return (
    <li className="rounded-xl border border-slate-200 bg-white p-4">
      <div className="flex items-center gap-3">
        <div className="min-w-0 flex-1">
          <p className="font-semibold">{title}</p>
          <p className="text-sm text-slate-600">{text}</p>
        </div>
        {done || finished ? (
          <Badge tone="green">Done</Badge>
        ) : (
          <Button variant="secondary" busy={busy} onClick={start} className="shrink-0">
            {busy ? "Confirm in wallet" : action}
          </Button>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-700">
          {error}
        </p>
      )}
    </li>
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
