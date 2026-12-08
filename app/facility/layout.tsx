"use client";

import { useQuery } from "@tanstack/react-query";
import { useParams } from "next/navigation";
import type { ReactNode } from "react";
import { CriticalAlerts } from "@/components/facility/CriticalAlerts";
import { PortalShell } from "@/components/portal/PortalShell";
import { RequireRole } from "@/components/portal/RequireRole";
import { api } from "@/lib/api/endpoints";
import { keys } from "@/lib/api/keys";
import type { Me } from "@/lib/api/schemas";
import { useAuth } from "@/lib/auth/AuthProvider";
import { useI18n } from "@/lib/i18n";

// A critical finding should reach the facility within a minute of landing.
const ALERTS_REFRESH_MS = 30_000;

function FacilityShell({ me, children }: { me: Me; children: ReactNode }) {
  const { session } = useAuth();
  const { t } = useI18n();
  const params = useParams<{ id?: string }>();
  const items = [
    {
      href: "/facility",
      label: t("nav.cases"),
      match: (p: string) => p === "/facility" || p.startsWith("/facility/cases"),
    },
    { href: "/facility/new", label: t("nav.newCase") },
  ];
  const alerts = useQuery({
    queryKey: keys.criticalAlerts(me.account),
    queryFn: ({ signal }) => api.criticalAlerts(session?.token ?? "", signal),
    enabled: !!session,
    refetchInterval: ALERTS_REFRESH_MS,
    refetchIntervalInBackground: true,
  });
  return (
    <PortalShell
      label={t("nav.facility")}
      items={items}
      name={me.facility?.name ?? t("nav.yourFacility")}
      detail={`${t("nav.facility")} · ${me.facility?.country ?? ""}`}
      account={me.account}
    >
      <CriticalAlerts alerts={alerts.data?.critical ?? []} openCaseId={params.id ?? null} />
      {children}
    </PortalShell>
  );
}

export default function FacilityLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole portal="facility">
      {(me) => <FacilityShell me={me}>{children}</FacilityShell>}
    </RequireRole>
  );
}
