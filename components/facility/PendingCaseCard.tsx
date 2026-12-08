"use client";

import { useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import { Card } from "@/components/ui/Card";
import { api } from "@/lib/api/endpoints";
import { keys } from "@/lib/api/keys";
import { cancelUpload } from "@/lib/api/uploads";
import { type PendingCase, pendingCases } from "@/lib/intake/pending";

type Linking = "idle" | "working" | "done" | { failed: string };

/**
 * A case started on this device and not finished. One already paid for only
 * needs its study attached, which happens on its own; anything else waits for
 * the facility to carry on or discard it.
 */
export function PendingCaseCard({ account, token }: { account: string; token: string }) {
  const queryClient = useQueryClient();
  const [pending, setPending] = useState<PendingCase | null>(null);
  const [linking, setLinking] = useState<Linking>("idle");
  const [discarding, setDiscarding] = useState(false);
  const tried = useRef(false);

  useEffect(() => setPending(pendingCases().load(account)), [account]);

  const link = async (p: PendingCase) => {
    if (!p.studyId || !p.caseId) return;
    setLinking("working");
    try {
      await api.linkStudy(token, p.studyId, p.caseId);
      await pendingCases().clear(account);
      setLinking("done");
      queryClient.invalidateQueries({ queryKey: keys.allCases });
    } catch (error) {
      setLinking({ failed: error instanceof Error ? error.message : "Something went wrong." });
    }
  };

  useEffect(() => {
    if (pending?.caseId && pending.studyId && !tried.current) {
      tried.current = true;
      void link(pending);
    }
  });

  if (!pending) return null;

  if (pending.caseId) {
    return (
      <Card className="mt-6 border-teal-200 bg-teal-50 p-5">
        <h2 className="font-semibold text-slate-900">Finishing up</h2>
        <p className="mt-1 text-sm text-slate-700" aria-live="polite">
          {linking === "done"
            ? `The study is attached to case #${pending.caseId}.`
            : typeof linking === "object"
              ? `Paid as case #${pending.caseId}, but the study could not be attached yet. ${linking.failed}`
              : `Paid as case #${pending.caseId}. Attaching the study now.`}
        </p>
        {typeof linking === "object" && (
          <Button variant="secondary" className="mt-3" onClick={() => link(pending)}>
            Try again
          </Button>
        )}
      </Card>
    );
  }

  const discard = async () => {
    setDiscarding(true);
    if (!pending.studyId) {
      await Promise.all(
        pending.files.map((f) =>
          f.uploadId ? cancelUpload(token, f.uploadId).catch(() => undefined) : null,
        ),
      );
    }
    await pendingCases().clear(account);
    setPending(null);
  };

  const count = pending.files.length;
  return (
    <Card className="mt-6 border-amber-300 bg-amber-50 p-5">
      <h2 className="font-semibold text-slate-900">Unfinished on this device</h2>
      <p className="mt-1 text-sm text-slate-700">
        {count} file{count === 1 ? "" : "s"}, started {new Date(pending.savedAt).toLocaleString()}.
        Nothing has been paid yet.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <ButtonLink href="/facility/new">
          {pending.studyId ? "Continue to pay" : "Continue"}
        </ButtonLink>
        <Button variant="secondary" busy={discarding} onClick={discard}>
          Discard
        </Button>
      </div>
    </Card>
  );
}
