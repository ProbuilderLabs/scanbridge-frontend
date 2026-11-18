"use client";

import { useParams } from "next/navigation";
import { ReaderWorkstationPage } from "@/components/reader/ReaderWorkstationPage";
import { useAuth, useMe } from "@/lib/auth/AuthProvider";

export default function ReaderCasePage() {
  const { id } = useParams<{ id: string }>();
  const { session } = useAuth();
  const me = useMe();
  if (!session || !me.data) return null;
  return <ReaderWorkstationPage caseId={id} session={session} me={me.data} />;
}
