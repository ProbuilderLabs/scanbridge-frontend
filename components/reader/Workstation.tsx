"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import Link from "next/link";
import { useEffect, useRef, useState } from "react";
import { ReportEditor, type SignState } from "@/components/report/ReportEditor";
import { UrgencyBadge } from "@/components/ui/Badge";
import { Button } from "@/components/ui/Button";
import { StudyViewer } from "@/components/viewer/StudyViewer";
import { api } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/http";
import { keys } from "@/lib/api/keys";
import type { Case, Me, Session, Study } from "@/lib/api/schemas";
import { modalityLabel } from "@/lib/cases";
import type { SendStep } from "@/lib/chain/send";
import { formatRemaining, shortAddress } from "@/lib/format";
import { clearDraft, loadDraft, pruneDrafts, saveDraft } from "@/lib/report/drafts";
import {
  buildReport,
  type Draft,
  draftFromReport,
  emptyDraft,
  reportHash,
  templateFor,
} from "@/lib/report/model";
import { useNow } from "@/lib/useNow";
import { loadFile } from "@/lib/viewer/load";
import { appendText } from "@/lib/viewer/measure";
import { clearCaseMeasures, measureKey, pruneMeasures } from "@/lib/viewer/measure-store";

export interface WorkstationActions {
  submit(caseId: string, reportHash: string, onStep: (step: SendStep) => void): Promise<unknown>;
}

const STEP_LABEL: Record<SendStep, string> = {
  prepare: "Checking",
  sign: "Confirm in your wallet",
  submit: "Sending",
  confirm: "Waiting for the network",
};

const DRAFT_DELAY_MS = 600;

/** null when there is no report yet. */
async function storedReport(token: string, caseId: string, signal: AbortSignal) {
  try {
    return await api.getReport(token, caseId, signal);
  } catch (error) {
    if (error instanceof ApiError && error.status === 404) return null;
    throw error;
  }
}

export function Workstation({
  caseId,
  session,
  me,
  actions,
}: {
  caseId: string;
  session: Session;
  me: Me;
  actions: WorkstationActions;
}) {
  const detail = useQuery({
    queryKey: keys.case(caseId),
    queryFn: ({ signal }) => api.getCase(caseId, signal),
  });
  const study = useQuery({
    queryKey: keys.caseStudy(caseId),
    queryFn: ({ signal }) => api.studyForCase(session.token, caseId, signal),
    retry: (count, error) => !(error instanceof ApiError && error.status === 404) && count < 2,
  });
  const report = useQuery({
    queryKey: keys.report(caseId),
    queryFn: ({ signal }) => storedReport(session.token, caseId, signal),
  });

  if (detail.isPending || study.isPending || report.isPending) {
    return (
      <p role="status" className="text-slate-400">
        Opening case #{caseId}…
      </p>
    );
  }
  const c = detail.data?.case;
  if (study.isError || detail.isError || report.isError || !c) {
    const missing = study.error instanceof ApiError && study.error.status === 404;
    return (
      <div className="max-w-lg">
        <h1 className="text-2xl font-bold text-slate-50">Case #{caseId}</h1>
        <p className="mt-2 text-slate-300">
          {missing
            ? "This case is not assigned to you, or its study has not arrived yet."
            : "We could not open this case. Check your connection and try again."}
        </p>
        <div className="mt-4 flex gap-3">
          {!missing && (
            <Button
              variant="bright"
              onClick={() => {
                detail.refetch();
                study.refetch();
                report.refetch();
              }}
            >
              Try again
            </Button>
          )}
          <Link href="/reader" className="self-center text-teal-300 underline">
            Back to the queue
          </Link>
        </div>
      </div>
    );
  }

  return (
    <Desk
      c={c}
      study={study.data}
      stored={report.data}
      session={session}
      me={me}
      actions={actions}
    />
  );
}

function Desk({
  c,
  study,
  stored,
  session,
  me,
  actions,
}: {
  c: Case;
  study: Study;
  stored: Awaited<ReturnType<typeof storedReport>>;
  session: Session;
  me: Me;
  actions: WorkstationActions;
}) {
  const queryClient = useQueryClient();
  const now = useNow();
  const locked = c.status !== "Claimed";
  const [draft, setDraft] = useState<Draft>(() => {
    if (locked && stored) return draftFromReport(stored.report);
    const local = loadDraft(session.account, c.id);
    if (local) return local.draft;
    return stored ? draftFromReport(stored.report) : emptyDraft(c.modality);
  });
  const [savedAt, setSavedAt] = useState<Date | null>(
    () => loadDraft(session.account, c.id)?.savedAt ?? null,
  );
  const [sign, setSign] = useState<SignState>({ busy: false });
  const [done, setDone] = useState(false);
  const firstRender = useRef(true);

  useEffect(() => {
    pruneDrafts();
    pruneMeasures();
  }, []);

  useEffect(() => {
    if (firstRender.current || locked || done) {
      firstRender.current = false;
      return;
    }
    const timer = setTimeout(() => {
      const at = Date.now();
      if (saveDraft(session.account, c.id, draft, at)) setSavedAt(new Date(at));
    }, DRAFT_DELAY_MS);
    return () => clearTimeout(timer);
  }, [draft, locked, done, session.account, c.id]);

  const submit = async () => {
    setSign({ busy: true, label: "Saving the report" });
    try {
      const signed = buildReport(draft, {
        caseId: c.id,
        modality: c.modality,
        reader: session.account,
        signedAt: new Date(),
      });
      const local = await reportHash(signed);
      const saved = await api.saveReport(session.token, signed);
      if (saved.reportHash !== local) {
        throw new Error("The server's hash does not match this report, so nothing was signed.");
      }
      await actions.submit(c.id, local, (step) => setSign({ busy: true, label: STEP_LABEL[step] }));
      clearDraft(session.account, c.id);
      clearCaseMeasures(session.account, c.id);
      setDone(true);
      setSign({ busy: false });
      queryClient.invalidateQueries({ queryKey: keys.case(c.id) });
      queryClient.invalidateQueries({ queryKey: keys.report(c.id) });
      queryClient.invalidateQueries({ queryKey: keys.allCases });
    } catch (error) {
      setSign({
        busy: false,
        error: error instanceof Error ? error.message : "The report was not submitted.",
      });
    }
  };

  const left = c.deadline ? c.deadline.getTime() - now.getTime() : null;
  const watermark = `Viewed by ${me.reader?.displayName ?? "reader"} · ${shortAddress(session.account)}`;

  return (
    <div className="-mx-5 -my-8 flex flex-col gap-0 sm:-mx-10 lg:h-dvh lg:flex-row">
      <title>{`Case #${c.id} · ScanBridge`}</title>
      <section aria-label="Study" className="h-[65dvh] min-w-0 lg:h-full lg:flex-1">
        <StudyViewer
          study={study}
          watermark={watermark}
          measure={{
            storageKey: (index) => measureKey(session.account, c.id, index),
            report:
              locked || done
                ? undefined
                : {
                    targets: templateFor(c.modality).findings,
                    onAdd: (target, text) =>
                      setDraft((d) => ({
                        ...d,
                        findings: {
                          ...d.findings,
                          [target]: appendText(d.findings[target] ?? "", text),
                        },
                      })),
                  },
          }}
          load={async (index, signal) => {
            const kind = study.manifest.files.find((f) => f.index === index)?.kind ?? "dicom";
            return loadFile(kind, await api.studyFile(session.token, study.studyId, index, signal));
          }}
        />
      </section>

      <aside className="flex flex-col gap-6 overflow-y-auto border-night-line px-5 py-6 lg:h-full lg:w-[440px] lg:border-l">
        <header>
          <p className="text-sm text-slate-400">
            <Link href="/reader" className="text-teal-300 underline">
              Queue
            </Link>{" "}
            / Case #{c.id}
          </p>
          <h1 className="mt-2 flex flex-wrap items-center gap-2 text-xl font-bold text-slate-50">
            {modalityLabel(c.modality)} <UrgencyBadge urgency={c.urgency} dark />
          </h1>
          {!locked && (
            <p className="mt-1 font-mono text-sm">
              {left === null ? (
                <span className="text-slate-400">No deadline</span>
              ) : left > 0 ? (
                <span className={left < 3_600_000 ? "text-amber-300" : "text-slate-300"}>
                  {formatRemaining(left)} left to report
                </span>
              ) : (
                <span className="text-red-300">Report deadline passed</span>
              )}
            </p>
          )}
        </header>

        {study.brief && (study.brief.region || study.brief.question) && (
          <div className="rounded-lg border border-night-line bg-night-raised px-4 py-3">
            {study.brief.region && (
              <p className="text-sm text-slate-400">
                Region: <span className="text-slate-200">{study.brief.region}</span>
              </p>
            )}
            {study.brief.question && (
              <p className="mt-1 text-slate-100">“{study.brief.question}”</p>
            )}
          </div>
        )}

        {done ? (
          <p
            role="status"
            className="rounded-xl border border-teal-700 bg-teal-950 px-5 py-4 text-teal-100"
          >
            Report submitted. Its hash is onchain and the facility has been sent the report. You are
            paid when they accept it or the review window ends.
          </p>
        ) : (
          locked && (
            <p className="rounded-lg border border-night-line bg-night-raised px-4 py-3 text-sm text-slate-300">
              {stored
                ? stored.verified
                  ? "Submitted. The report matches the hash onchain."
                  : "Submitted. The onchain hash is still being checked."
                : "This case is no longer open for a report."}
            </p>
          )
        )}

        {(!locked || stored) && (
          <ReportEditor
            modality={c.modality}
            draft={draft}
            onChange={setDraft}
            savedAt={savedAt}
            onSign={submit}
            sign={sign}
            locked={locked || done}
          />
        )}
      </aside>
    </div>
  );
}
