"use client";

import { Suspense } from "react";
import { CasesScreen } from "@/components/facility/CasesScreen";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function FacilityPage() {
  const { session } = useAuth();
  if (!session) return null;
  return (
    <Suspense>
      <CasesScreen account={session.account} token={session.token} />
    </Suspense>
  );
}
