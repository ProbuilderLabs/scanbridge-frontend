"use client";

import type { ReactNode } from "react";
import { PortalShell } from "@/components/portal/PortalShell";
import { RequireRole } from "@/components/portal/RequireRole";

const items = [
  {
    href: "/facility",
    label: "Cases",
    match: (p: string) => p === "/facility" || p.startsWith("/facility/cases"),
  },
  { href: "/facility/new", label: "New case" },
];

export default function FacilityLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole portal="facility">
      {(me) => (
        <PortalShell
          label="Facility"
          items={items}
          name={me.facility?.name ?? "Your facility"}
          detail={`Facility · ${me.facility?.country ?? ""}`}
          account={me.account}
        >
          {children}
        </PortalShell>
      )}
    </RequireRole>
  );
}
