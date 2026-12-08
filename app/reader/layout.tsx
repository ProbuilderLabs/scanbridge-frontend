"use client";

import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { PortalShell } from "@/components/portal/PortalShell";
import { RequireRole } from "@/components/portal/RequireRole";
import { offersQuery } from "@/components/reader/QueueScreen";
import type { Me } from "@/lib/api/schemas";
import { useAuth } from "@/lib/auth/AuthProvider";
import { MODALITIES } from "@/lib/modalities";

function modalityNames(flags: number) {
  return MODALITIES.filter((m) => flags & m.flag)
    .map((m) => m.label.replace("Chest and limb ", ""))
    .join(", ");
}

function ReaderShell({ me, children }: { me: Me; children: ReactNode }) {
  const { session } = useAuth();
  // Shares its cache with the queue, so the count costs no extra request.
  const offers = useQuery({
    ...offersQuery(session as NonNullable<typeof session>),
    enabled: !!session,
  });
  const items = [
    {
      href: "/reader",
      label: "Queue",
      match: (p: string) => p === "/reader" || p.startsWith("/reader/cases"),
      count: offers.data?.offers.length ?? 0,
    },
    { href: "/reader/earnings", label: "Earnings" },
  ];
  return (
    <PortalShell
      label="Reader"
      items={items}
      name={me.reader?.displayName ?? "Specialist"}
      detail={modalityNames(me.reader?.modalities ?? 0) || "Specialist"}
      account={me.account}
      dark
    >
      {children}
    </PortalShell>
  );
}

export default function ReaderLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole portal="reader" dark>
      {(me) => <ReaderShell me={me}>{children}</ReaderShell>}
    </RequireRole>
  );
}
