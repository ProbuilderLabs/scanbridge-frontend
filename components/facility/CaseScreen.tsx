"use client";

import { useQuery } from "@tanstack/react-query";
import { Button, ButtonLink } from "@/components/ui/Button";
import { api } from "@/lib/api/endpoints";
import { ApiError } from "@/lib/api/http";
import { keys } from "@/lib/api/keys";
import { isClosed } from "@/lib/domain";
import { useNow } from "@/lib/useNow";
import { CaseDetail } from "./CaseDetail";

export function CaseScreen({ id, account }: { id: string; account: string }) {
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

  return <CaseDetail detail={detail.data} reader={reader.data?.reader ?? null} now={now} />;
}

function Message({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="mx-auto max-w-[1100px] py-10 text-slate-600">
      <h1 className="text-2xl font-bold text-slate-900">{title}</h1>
      <div className="mt-2">{children}</div>
    </div>
  );
}
