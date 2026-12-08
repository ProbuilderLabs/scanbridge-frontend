"use client";

import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Button, ButtonLink } from "@/components/ui/Button";
import { api } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/http";
import { keys } from "@/lib/api/keys";
import type { StoredReport } from "@/lib/api/schemas";
import { type CaseStatus, isClosed } from "@/lib/domain";
import { shortAddress } from "@/lib/format";
import { useNow } from "@/lib/useNow";
import { CaseDetail } from "./CaseDetail";
import { CaseTimeline } from "./CaseTimeline";
import { ReportPending, ReportView } from "./ReportView";

/** States in which the report hash is onchain, so the facility may read it. */
const REPORTED: readonly CaseStatus[] = ["Reported", "Disputed", "Paid", "Refunded", "Split"];

export function CaseScreen({ id, account, token }: { id: string; account: string; token: string }) {
  const now = useNow();
  const detail = useQuery({
    queryKey: keys.case(id),
    queryFn: ({ signal }) => api.getCase(id, signal),
    refetchInterval: (q) => (q.state.data && isClosed(q.state.data.case.status) ? false : 30_000),
  });
  const readerAddress = detail.data?.case.readerAddress ?? null;
  const reader = useQuery({
    queryKey: keys.reader(readerAddress ?? ""),
    queryFn: ({ signal }) => api.reader(readerAddress as string, signal),
    enabled: readerAddress !== null,
    staleTime: 5 * 60_000,
  });
  const status = detail.data?.case.status;
  const reported =
    detail.data?.case.facilityAddress === account &&
    !!detail.data.case.reportHash &&
    !!status &&
    REPORTED.includes(status);
  const report = useQuery({
    queryKey: keys.report(id),
    queryFn: ({ signal }) => api.getReport(token, id, signal),
    enabled: reported,
    staleTime: 5 * 60_000,
  });
  const owned = detail.data?.case.facilityAddress === account;
  const history = useQuery({
    queryKey: keys.caseHistory(id),
    queryFn: ({ signal }) => api.caseHistory(token, id, signal),
    enabled: owned,
    staleTime: 30_000,
  });
  const queryClient = useQueryClient();
  const acknowledge = useMutation({
    mutationFn: () => api.acknowledgeReport(token, id),
    onSuccess: (ack) => {
      queryClient.setQueryData(keys.report(id), (old: StoredReport | undefined) =>
        old ? { ...old, ...ack } : old,
      );
      queryClient.invalidateQueries({ queryKey: keys.criticalAlerts(account) });
    },
  });

  if (detail.isPending) {
    return (
      <p role="status" className="text-slate-600">
        Loading case #{id}
      </p>
    );
  }

  const missing =
    (detail.error instanceof ApiError &&
      (detail.error.status === 404 || detail.error.status === 400)) ||
    (detail.data && detail.data.case.facilityAddress !== account);
  if (missing) {
    return (
      <Message title={`Case #${id} is not one of yours`}>
        <p>It may belong to another facility, or the link is wrong.</p>
        <ButtonLink href="/facility" variant="secondary" className="mt-5">
          Back to your cases
        </ButtonLink>
      </Message>
    );
  }

  if (!detail.data) {
    return (
      <Message title="We could not load this case">
        <p>Check your connection. Nothing on the contract has changed.</p>
        <Button variant="secondary" className="mt-5" onClick={() => detail.refetch()}>
          Try again
        </Button>
      </Message>
    );
  }

  const c = detail.data.case;
  const signedBy =
    reader.data?.reader.displayName ??
    (c.readerAddress ? shortAddress(c.readerAddress) : "the reader");
  return (
    <CaseDetail
      detail={detail.data}
      reader={reader.data?.reader ?? null}
      now={now}
      history={
        <CaseTimeline
          entries={history.data?.history}
          isLoading={history.isPending}
          isError={history.isError}
          onRetry={() => history.refetch()}
        />
      }
      report={
        !reported ? undefined : report.data ? (
          <ReportView
            stored={report.data}
            onchainHash={c.reportHash}
            signedBy={signedBy}
            onAcknowledge={() => acknowledge.mutate()}
            acknowledging={{
              busy: acknowledge.isPending,
              error: acknowledge.isError
                ? `${acknowledge.error.message} The acknowledgement was not recorded.`
                : null,
            }}
          />
        ) : (
          <ReportPending failed={report.isError} onRetry={() => report.refetch()} />
        )
      }
    />
  );
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[1100px] py-10 text-slate-600">
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      <div className="mt-2">{children}</div>
    </div>
  );
}
