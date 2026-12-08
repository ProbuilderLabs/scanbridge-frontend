"use client";

import { ReaderEarningsPage } from "@/components/reader/ReaderEarningsPage";
import { useMe } from "@/lib/auth/AuthProvider";

export default function EarningsPage() {
  const me = useMe();
  if (!me.data) return null;
  return <ReaderEarningsPage me={me.data} />;
}
