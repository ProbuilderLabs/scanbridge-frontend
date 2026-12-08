"use client";

import { NewCaseScreen } from "@/components/intake/NewCaseScreen";
import { useAuth, useMe } from "@/lib/auth/AuthProvider";

export default function NewCasePage() {
  const { session } = useAuth();
  const me = useMe();
  if (!session || !me.data) return null;
  return <NewCaseScreen session={session} me={me.data} />;
}
