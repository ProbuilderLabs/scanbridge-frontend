"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { ApiError } from "@/lib/api/http";
import type { OpenCaseStep } from "@/lib/chain/open-case";
import { formatWindow, MIN_PRICE, TIERS } from "@/lib/chain/tiers";
import { cx } from "@/lib/cx";
import { DEFAULT_FEE_BPS, URGENCIES, URGENCY_LABEL, type Urgency } from "@/lib/domain";
import { formatUsdc, parseUsdc, readerShare } from "@/lib/format";
import { formatBytes, roomFor } from "@/lib/intake/files";
import type { Rect } from "@/lib/intake/image";
import type { CaseDraft, PendingCase } from "@/lib/intake/pending";
import { finalizeFile, type PreparedFile, prepareFile, readyToSend } from "@/lib/intake/prepare";
import { MODALITIES } from "@/lib/modalities";
import { useOnline } from "@/lib/useOnline";
import { DropZone, FileList } from "./FileList";
import { RedactionEditor } from "./RedactionEditor";

const LIVE = MODALITIES.filter((m) => m.phase === "mvp");

export interface NewCaseActions {
  /** Keeps the case on this device and uploads it, carrying on a kept one if there is one. */
  upload(
    draft: CaseDraft,
    files: File[],
    onProgress: (sent: number, total: number) => void,
  ): Promise<{ studyId: string; studyHash: string }>;
  open(
    input: {
      modality: number;
      urgency: Urgency;
      price: bigint;
      studyHash: string;
      claimWindow: number;
      reportWindow: number;
    },
    onStep: (step: OpenCaseStep) => void,
  ): Promise<{ caseId: string }>;
  link(studyId: string, caseId: string): Promise<void>;
  done(caseId: string): void;
  /** Forgets the kept case and cancels its uploads. */
  discard(): Promise<void>;
}

type Stage = "clean" | "upload" | OpenCaseStep | "link";

const STAGE_LABEL: Record<Stage, string> = {
  clean: "Removing patient details",
  upload: "Uploading the study",
  prepare: "Checking with the contract",
  sign: "Approve the payment in your wallet",
  submit: "Sending to the network",
  confirm: "Waiting for the network",
  link: "Attaching the study to the case",
};

type Phase =
  | { kind: "editing" }
  | { kind: "working"; stage: Stage }
  /** `offline`: the connection dropped, so it is tried again once it is back. */
  | { kind: "failed"; message: string; declined: boolean; offline: boolean };

type Step = 1 | 2 | 3;
const STEP_TITLE: Record<Step, string> = { 1: "What needs reading", 2: "Files", 3: "Pay" };

function priceError(text: string): string | null {
  try {
    return parseUsdc(text) < MIN_PRICE ? `The minimum is ${formatUsdc(MIN_PRICE)} USDC.` : null;
  } catch {
    return "Enter an amount like 25 or 25.50.";
  }
}

export function NewCaseForm({
  actions,
  walletName,
  resume = null,
  onDiscarded,
}: {
  actions: NewCaseActions;
  walletName: string;
  /** A case kept on this device from an earlier visit, to carry on. */
  resume?: PendingCase | null;
  onDiscarded?: () => void;
}) {
  const [modality, setModality] = useState(resume?.modality ?? 1);
  const [urgency, setUrgency] = useState<Urgency>(resume?.urgency ?? "Routine");
  const [price, setPrice] = useState(resume?.price ?? TIERS.Routine.suggestedPrice);
  const [region, setRegion] = useState(resume?.region ?? "");
  const [question, setQuestion] = useState(resume?.question ?? "");
  const [files, setFiles] = useState<PreparedFile[]>([]);
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [boxes, setBoxes] = useState<Record<string, Rect[]>>({});
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [phase, setPhase] = useState<Phase>({ kind: "editing" });
  // Phones show one step at a time; wider screens show everything.
  const [step, setStep] = useState<Step>(resume ? 3 : 1);
  const online = useOnline();
  const [sent, setSent] = useState<number | null>(null);
  const [begun, setBegun] = useState(resume !== null);
  // What already landed, so a retry continues instead of paying twice.
  const progress = useRef<{ studyId?: string; studyHash?: string; caseId?: string }>({
    studyId: resume?.studyId ?? undefined,
    studyHash: resume?.studyHash ?? undefined,
    caseId: resume?.caseId ?? undefined,
  });

  const modalityLabel = LIVE.find((m) => m.flag === modality)?.label ?? "study";
  const tier = TIERS[urgency];
  const priceProblem = priceError(price);
  const working = phase.kind === "working";
  // Once sending starts the case is kept as it was; change it by discarding.
  const locked = working || begun;
  const firstUnchecked = files.findIndex(
    (f) => !f.problem && f.review !== "clean" && !checked.has(f.id),
  );
  const ready = (resume ? true : readyToSend(files, checked)) && !priceProblem && !adding;

  const preview = useMemo(() => {
    const f = files.find((x) => x.id === selected);
    return f?.review === "paint" ? URL.createObjectURL(f.original) : null;
  }, [files, selected]);
  useEffect(() => () => (preview ? URL.revokeObjectURL(preview) : undefined), [preview]);

  const pickModality = (flag: number) => {
    setModality(flag);
    // Kinds allowed differ by modality, so files are checked again from scratch.
    setFiles([]);
    setChecked(new Set());
    setBoxes({});
    setSelected(null);
  };

  const pickUrgency = (u: Urgency) => {
    if (price === TIERS[urgency].suggestedPrice) setPrice(TIERS[u].suggestedPrice);
    setUrgency(u);
  };

  const add = async (picked: File[]) => {
    setAdding(true);
    const room = roomFor(files.length);
    const prepared = await Promise.all(
      picked.slice(0, room).map((f) => prepareFile(f, modality, modalityLabel)),
    );
    setFiles((current) => [...current, ...prepared]);
    const first = prepared.find((p) => !p.problem && p.review !== "clean");
    if (first && !selected) setSelected(first.id);
    setAdding(false);
  };

  const remove = (id: string) => {
    setFiles((current) => current.filter((f) => f.id !== id));
    if (selected === id) setSelected(null);
  };

  const setCheck = (id: string, value: boolean) =>
    setChecked((current) => {
      const next = new Set(current);
      if (value) next.add(id);
      else next.delete(id);
      return next;
    });

  const submit = async () => {
    const p = progress.current;
    try {
      if (!p.studyId || !p.studyHash) {
        let clean: File[] = [];
        if (!begun) {
          setPhase({ kind: "working", stage: "clean" });
          clean = await Promise.all(files.map((f) => finalizeFile(f, boxes[f.id] ?? [])));
        }
        setPhase({ kind: "working", stage: "upload" });
        setSent(null);
        setBegun(true);
        Object.assign(
          p,
          await actions.upload({ modality, urgency, price, region, question }, clean, (n, total) =>
            setSent(total > 0 ? Math.floor((n / total) * 100) : 0),
          ),
        );
      }
      if (!p.caseId) {
        const opened = await actions.open(
          {
            modality,
            urgency,
            price: parseUsdc(price),
            studyHash: p.studyHash as string,
            claimWindow: tier.claimWindow,
            reportWindow: tier.reportWindow,
          },
          (stage) => setPhase({ kind: "working", stage }),
        );
        p.caseId = opened.caseId;
      }
      setPhase({ kind: "working", stage: "link" });
      await actions.link(p.studyId as string, p.caseId);
      actions.done(p.caseId);
    } catch (error) {
      const declined =
        typeof error === "object" && error !== null && "kind" in error && error.kind === "declined";
      setPhase({
        kind: "failed",
        declined,
        offline: error instanceof ApiError && error.status === 0,
        message: error instanceof Error ? error.message : "Something went wrong.",
      });
    }
  };

  // Carry on by itself when the connection comes back.
  const resumeWhenOnline = useRef(() => {});
  resumeWhenOnline.current = () => {
    if (phase.kind === "failed" && phase.offline) void submit();
  };
  useEffect(() => {
    const on = () => resumeWhenOnline.current();
    window.addEventListener("online", on);
    return () => window.removeEventListener("online", on);
  }, []);

  const discard = async () => {
    await actions.discard();
    onDiscarded?.();
  };

  const selectedFile = files.find((f) => f.id === selected) ?? null;
  const canDiscard = begun && !working && !progress.current.caseId;
  const stageLabel = (stage: Stage) =>
    stage === "upload" && sent !== null ? `${STAGE_LABEL.upload} · ${sent}%` : STAGE_LABEL[stage];
  const fundLabel =
    resume?.caseId && phase.kind !== "failed"
      ? `Attach the study to case #${resume.caseId}`
      : phase.kind === "failed"
        ? progress.current.caseId
          ? "Attach the study again"
          : "Try again"
        : firstUnchecked >= 0
          ? `Check ${files[firstUnchecked]?.kind === "dicom" ? `image ${firstUnchecked + 1}` : files[firstUnchecked]?.name} first`
          : `Upload and fund ${priceProblem ? "" : formatUsdc(parseUsdc(price))} USDC`;

  return (
    <div className="mx-auto max-w-[1100px]">
      <title>New case · ScanBridge</title>
      <h1 className="text-3xl font-bold text-slate-900">New case</h1>
      <p className="mt-1 text-sm font-semibold text-teal-800 sm:hidden">
        Step {step} of 3 · {STEP_TITLE[step]}
      </p>
      <p className="mt-1 max-w-2xl text-slate-600">
        Patient details are removed in this browser before anything is sent. The reader only sees
        the scan and your question.
      </p>
      {resume && (
        <div className="mt-6 rounded-xl border border-amber-300 bg-amber-50 p-5">
          <h2 className="font-semibold text-slate-900">Unfinished on this device</h2>
          <p className="mt-1 text-sm text-slate-700">
            {resume.caseId
              ? `Paid as case #${resume.caseId}. The study still needs attaching to it.`
              : `Started ${new Date(resume.savedAt).toLocaleString()}. Nothing has been paid yet. It carries on from where it stopped.`}
          </p>
        </div>
      )}

      <div className="mt-6 flex flex-wrap gap-6">
        <section className="flex min-w-0 flex-[999_1_520px] flex-col gap-6">
          <Card className={cx("p-6", step !== 1 && "max-sm:hidden")}>
            <h2 className="text-lg font-semibold text-slate-900">1. What needs reading</h2>
            <fieldset className="mt-4" disabled={locked}>
              <legend className="text-sm font-semibold text-slate-700">Study</legend>
              <div className="mt-2 flex flex-wrap gap-2">
                {LIVE.map((m) => (
                  <Choice
                    key={m.flag}
                    on={modality === m.flag}
                    onClick={() => pickModality(m.flag)}
                  >
                    {m.label}
                  </Choice>
                ))}
              </div>
            </fieldset>
            <fieldset className="mt-5" disabled={locked}>
              <legend className="text-sm font-semibold text-slate-700">Urgency</legend>
              <div className="mt-2 grid grid-cols-[repeat(auto-fit,minmax(140px,1fr))] gap-2">
                {URGENCIES.map((u) => (
                  <Choice key={u} on={urgency === u} onClick={() => pickUrgency(u)}>
                    <span className="block font-semibold">{URGENCY_LABEL[u]}</span>
                    <span className="block text-sm font-normal opacity-80">
                      Claim within {formatWindow(TIERS[u].claimWindow)}
                    </span>
                  </Choice>
                ))}
              </div>
            </fieldset>
            <div className="mt-5 grid grid-cols-[repeat(auto-fit,minmax(200px,1fr))] gap-4">
              <Field id="case-region" label="Region" hint="For example: chest, PA view">
                <input
                  id="case-region"
                  aria-describedby="case-region-hint"
                  value={region}
                  maxLength={80}
                  disabled={locked}
                  onChange={(e) => setRegion(e.target.value)}
                  className={inputClass}
                />
              </Field>
              <Field
                id="case-price"
                label="Reading fee (USDC)"
                hint={
                  priceProblem ??
                  `The reader gets ${formatUsdc(readerShare(parseUsdc(price), DEFAULT_FEE_BPS))}.`
                }
                error={!!priceProblem}
              >
                <input
                  id="case-price"
                  aria-describedby="case-price-hint"
                  value={price}
                  inputMode="decimal"
                  disabled={locked}
                  aria-invalid={!!priceProblem}
                  onChange={(e) => setPrice(e.target.value)}
                  className={cx(inputClass, "font-mono")}
                />
              </Field>
            </div>
            <Field
              id="case-question"
              label="Clinical question for the reader"
              hint="No names, dates of birth or record numbers."
              className="mt-4"
            >
              <textarea
                id="case-question"
                aria-describedby="case-question-hint"
                value={question}
                rows={3}
                maxLength={1000}
                disabled={locked}
                onChange={(e) => setQuestion(e.target.value)}
                className={inputClass}
              />
            </Field>
          </Card>

          {resume ? (
            <Card className={cx("p-6", step !== 2 && "max-sm:hidden")}>
              <h2 className="text-lg font-semibold text-slate-900">2. Files</h2>
              <p className="mt-1 text-sm text-slate-600">
                {resume.studyId
                  ? "Uploaded. The cleaned copies were removed from this device."
                  : "Cleaned copies kept on this device until they are sent."}
              </p>
              <ul className="mt-3 divide-y divide-slate-100 text-sm">
                {resume.files.map((f) => (
                  <li key={f.name} className="flex justify-between gap-4 py-2">
                    <span className="truncate text-slate-900">{f.name}</span>
                    <span className="shrink-0 text-slate-600">{formatBytes(f.size)}</span>
                  </li>
                ))}
              </ul>
            </Card>
          ) : (
            <Card className={cx("p-6", step !== 2 && "max-sm:hidden")}>
              <h2 className="text-lg font-semibold text-slate-900">2. Files</h2>
              <div className="mt-4">
                <DropZone
                  onFiles={add}
                  disabled={locked || adding || roomFor(files.length) === 0}
                  room={roomFor(files.length)}
                />
              </div>
              {adding && (
                <p role="status" className="mt-3 text-sm text-slate-600">
                  Removing patient details…
                </p>
              )}
              <FileList
                files={files}
                checked={checked}
                selected={selected}
                onSelect={setSelected}
                onRemove={remove}
                locked={locked}
              />
            </Card>
          )}
        </section>

        <aside className="flex flex-[1_1_340px] flex-col gap-6">
          {selectedFile && selectedFile.review !== "clean" && !selectedFile.problem && (
            <Card className={cx("p-6", step !== 2 && "max-sm:hidden")}>
              <h2 className="font-semibold text-slate-900">Privacy check · {selectedFile.name}</h2>
              {selectedFile.review === "paint" && preview ? (
                <div className="mt-4">
                  <RedactionEditor
                    src={preview}
                    name={selectedFile.name}
                    boxes={boxes[selectedFile.id] ?? []}
                    onChange={(b) => setBoxes((all) => ({ ...all, [selectedFile.id]: b }))}
                    checked={checked.has(selectedFile.id)}
                    onCheckedChange={(v) => setCheck(selectedFile.id, v)}
                  />
                </div>
              ) : (
                <div className="mt-2 text-sm text-slate-700">
                  <p>
                    {selectedFile.kind === "pdf"
                      ? "A PDF cannot be painted over here. Open it and make sure no patient name, date of birth or number is printed on it. If one is, take a photo of the strip instead and cover it."
                      : "This DICOM says text is burned into the pixels, which cannot be painted over here. Open it in your viewer and check the text is not personal, or export it as an image and add that instead."}
                  </p>
                  <label className="mt-4 flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3">
                    <input
                      type="checkbox"
                      className="mt-0.5 size-4 accent-teal-700"
                      checked={checked.has(selectedFile.id)}
                      onChange={(e) => setCheck(selectedFile.id, e.target.checked)}
                    />
                    I checked this file and nothing in it identifies the patient.
                  </label>
                </div>
              )}
            </Card>
          )}

          <Card className={cx("p-6", step !== 3 && "max-sm:hidden")}>
            <h2 className="font-semibold text-slate-900">3. Fund the case</h2>
            <dl className="mt-4 space-y-2 text-sm">
              <Row
                label="Reading fee"
                value={priceProblem ? "–" : `${formatUsdc(parseUsdc(price))} USDC`}
              />
              <Row label="Claim window" value={formatWindow(tier.claimWindow)} />
              <Row label="Report due within" value={formatWindow(tier.reportWindow)} />
              <Row label="Refund if unclaimed" value="Full, automatic" />
            </dl>
            <Button
              size="lg"
              className="mt-5 w-full"
              busy={working}
              disabled={!ready && phase.kind !== "failed"}
              onClick={submit}
            >
              {working ? stageLabel(phase.stage) : fundLabel}
            </Button>
            {canDiscard && (
              <Button variant="secondary" className="mt-2 w-full" onClick={discard}>
                Discard and start again
              </Button>
            )}
            <div aria-live="polite">
              {!online && (working || phase.kind === "failed") && (
                <p role="status" className="mt-3 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">
                  No signal. Nothing is lost, and it carries on by itself when the connection is
                  back.
                </p>
              )}
              {phase.kind === "failed" ? (
                <p
                  role="alert"
                  className={cx("mt-3 text-sm", phase.declined ? "text-slate-700" : "text-red-700")}
                >
                  {phase.message}
                  {progress.current.studyId
                    ? " Your files are already uploaded; trying again does not send them twice."
                    : begun &&
                      " What already arrived is kept; trying again sends only the rest, even after a reload."}
                </p>
              ) : (
                <p className="mt-3 text-sm text-slate-600">
                  {walletName} asks you to approve moving the fee into the escrow contract. Nobody
                  else can move it.
                </p>
              )}
            </div>
          </Card>
        </aside>
      </div>

      <nav
        aria-label="Steps"
        className="sticky bottom-0 -mx-5 mt-6 flex gap-2 border-t border-slate-200 bg-white p-3 sm:hidden"
      >
        {step > 1 && !working && (
          <Button variant="secondary" onClick={() => setStep((s) => (s - 1) as Step)}>
            Back
          </Button>
        )}
        {step === 1 && (
          <Button className="flex-1" disabled={!!priceProblem} onClick={() => setStep(2)}>
            Next: files
          </Button>
        )}
        {step === 2 && (
          <Button className="flex-1" disabled={!ready} onClick={() => setStep(3)}>
            Next: pay
          </Button>
        )}
      </nav>
    </div>
  );
}

const inputClass =
  "mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-slate-900 disabled:bg-slate-100 aria-invalid:border-red-600";

function Field({
  id,
  label,
  hint,
  error = false,
  className,
  children,
}: {
  id: string;
  label: string;
  hint: string;
  error?: boolean;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={className}>
      <label htmlFor={id} className="text-sm font-semibold text-slate-700">
        {label}
      </label>
      {children}
      <span
        id={`${id}-hint`}
        className={cx("mt-1 block text-[13px]", error ? "text-red-700" : "text-slate-600")}
      >
        {hint}
      </span>
    </div>
  );
}

function Choice({
  on,
  onClick,
  children,
}: {
  on: boolean;
  onClick(): void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cx(
        "min-h-11 rounded-lg border px-4 py-2 text-left font-medium",
        on
          ? "border-teal-700 bg-teal-50 text-teal-900"
          : "border-slate-300 bg-white text-slate-700 hover:bg-slate-50",
      )}
    >
      {children}
    </button>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex justify-between gap-4">
      <dt className="text-slate-600">{label}</dt>
      <dd className="font-mono text-slate-900">{value}</dd>
    </div>
  );
}
