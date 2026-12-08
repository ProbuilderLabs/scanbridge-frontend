"use client";

import { useParams } from "next/navigation";
import { CaseScreen } from "@/components/facility/CaseScreen";
import { useAuth } from "@/lib/auth/AuthProvider";

export default function FacilityCasePage() {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  if (!session) return null;
  return <CaseScreen id={id} account={session.account} token={session.token} />;
}
