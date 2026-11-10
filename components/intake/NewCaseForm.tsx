"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import type { OpenCaseStep } from "@/lib/chain/open-case";
import { formatWindow, MIN_PRICE, TIERS } from "@/lib/chain/tiers";
import { cx } from "@/lib/cx";
import { DEFAULT_FEE_BPS, URGENCIES, URGENCY_LABEL, type Urgency } from "@/lib/domain";
import { formatUsdc, parseUsdc, readerShare } from "@/lib/format";
import { roomFor } from "@/lib/intake/files";
import type { Rect } from "@/lib/intake/image";
import { finalizeFile, type PreparedFile, prepareFile, readyToSend } from "@/lib/intake/prepare";
import { MODALITIES } from "@/lib/modalities";
import { DropZone, FileList } from "./FileList";
import { RedactionEditor } from "./RedactionEditor";

const LIVE = MODALITIES.filter((m) => m.phase === "mvp");

export interface NewCaseActions {
  upload(
    modality: number,
    files: File[],
    brief: { region: string; question: string },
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
  | { kind: "failed"; message: string; declined: boolean };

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
}: {
  actions: NewCaseActions;
  walletName: string;
}) {
  const [modality, setModality] = useState(1);
  const [urgency, setUrgency] = useState<Urgency>("Routine");
  const [price, setPrice] = useState(TIERS.Routine.suggestedPrice);
  const [region, setRegion] = useState("");
  const [question, setQuestion] = useState("");
  const [files, setFiles] = useState<PreparedFile[]>([]);
  const [adding, setAdding] = useState(false);
  const [selected, setSelected] = useState<string | null>(null);
  const [boxes, setBoxes] = useState<Record<string, Rect[]>>({});
  const [checked, setChecked] = useState<Set<string>>(new Set());
  const [phase, setPhase] = useState<Phase>({ kind: "editing" });
  // What already landed, so a retry continues instead of paying twice.
  const progress = useRef<{ studyId?: string; studyHash?: string; caseId?: string }>({});

  const modalityLabel = LIVE.find((m) => m.flag === modality)?.label ?? "study";
  const tier = TIERS[urgency];
  const priceProblem = priceError(price);
  const working = phase.kind === "working";
  const locked = working || progress.current.studyId !== undefined;
  const firstUnchecked = files.findIndex(
    (f) => !f.problem && f.review !== "clean" && !checked.has(f.id),
  );
  const ready = readyToSend(files, checked) && !priceProblem && !adding;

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
        setPhase({ kind: "working", stage: "clean" });
        const clean = await Promise.all(files.map((f) => finalizeFile(f, boxes[f.id] ?? [])));
        setPhase({ kind: "working", stage: "upload" });
        Object.assign(p, await actions.upload(modality, clean, { region, question }));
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
        message: error instanceof Error ? error.message : "Something went wrong.",
      });
    }
  };

  const selectedFile = files.find((f) => f.id === selected) ?? null;
  const fundLabel =
    phase.kind === "failed"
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
      <p className="mt-1 max-w-2xl text-slate-600">
        Patient details are removed in this browser before anything is sent. The reader only sees
        the scan and your question.
      </p>

      <div className="mt-6 flex flex-wrap gap-6">
        <section className="flex min-w-0 flex-[999_1_520px] flex-col gap-6">
          <Card className="p-6">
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

          <Card className="p-6">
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
        </section>

        <aside className="flex flex-[1_1_340px] flex-col gap-6">
          {selectedFile && selectedFile.review !== "clean" && !selectedFile.problem && (
            <Card className="p-6">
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

          <Card className="p-6">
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
              {working ? STAGE_LABEL[phase.stage] : fundLabel}
            </Button>
            <div aria-live="polite">
              {phase.kind === "failed" ? (
                <p
                  role="alert"
                  className={cx("mt-3 text-sm", phase.declined ? "text-slate-700" : "text-red-700")}
                >
                  {phase.message}
                  {progress.current.studyId &&
                    " Your files are already uploaded; trying again does not send them twice."}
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
