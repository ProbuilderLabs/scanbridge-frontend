"use client";

import { ReaderQueuePage } from "@/components/reader/ReaderQueuePage";
import { useAuth, useMe } from "@/lib/auth/AuthProvider";

export default function ReaderPage() {
  const { session } = useAuth();
  const me = useMe();
  if (!session || !me.data) return null;
  return <ReaderQueuePage session={session} me={me.data} />;
}
