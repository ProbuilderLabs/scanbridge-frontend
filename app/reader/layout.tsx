"use client";

import type { ReactNode } from "react";
import { PortalShell } from "@/components/portal/PortalShell";
import { RequireRole } from "@/components/portal/RequireRole";
import { MODALITIES } from "@/lib/modalities";

const items = [
  {
    href: "/reader",
    label: "Queue",
    match: (p: string) => p === "/reader" || p.startsWith("/reader/cases"),
  },
];

function modalityNames(flags: number) {
  return MODALITIES.filter((m) => flags & m.flag)
    .map((m) => m.label.replace("Chest and limb ", ""))
    .join(", ");
}

export default function ReaderLayout({ children }: { children: ReactNode }) {
  return (
    <RequireRole portal="reader" dark>
      {(me) => (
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
      )}
    </RequireRole>
  );
}
