"use client";

import { usePathname, useRouter } from "next/navigation";
import { type ReactNode, useEffect } from "react";
import { Button, ButtonLink } from "@/components/ui/Button";
import type { Facility, Me, Reader } from "@/lib/api/schemas";
import { useAuth, useMe } from "@/lib/auth/AuthProvider";
import { cx } from "@/lib/cx";

export type Role = "facility" | "reader";

const ROLE_WORDS: Record<Role, string> = {
  facility: "verified facilities",
  reader: "verified specialists",
};

export function recordFor(me: Me, role: Role): Facility | Reader | null {
  return role === "facility" ? me.facility : me.reader;
}

/**
 * Shows `children(me)` only to a signed in account whose record for `portal`
 * is active. Everyone else is sent to sign in or told why they cannot enter.
 */
export function RequireRole({
  portal: role,
  dark = false,
  children,
}: {
  portal: Role;
  dark?: boolean;
  children: (me: Me) => ReactNode;
}) {
  const { status, signOut } = useAuth();
  const me = useMe();
  const router = useRouter();
  const pathname = usePathname();

  useEffect(() => {
    if (status === "signed-out") router.replace(`/sign-in?next=${encodeURIComponent(pathname)}`);
  }, [status, router, pathname]);

  if (status !== "signed-in" || me.isPending) return <Loading dark={dark} />;

  if (me.isError) {
    return (
      <Notice dark={dark} title="We could not load your account">
        <p>Check your connection and try again.</p>
        <Button className="mt-5" onClick={() => me.refetch()}>
          Try again
        </Button>
      </Notice>
    );
  }

  const record = recordFor(me.data, role);
  if (record?.status !== "Active") {
    return (
      <Notice dark={dark} title={`This area is for ${ROLE_WORDS[role]}`}>
        <p>
          {record
            ? `Your record is ${record.status.toLowerCase()}. You can come in once it is active.`
            : `This account has no ${role === "facility" ? "facility" : "specialist"} record.`}
        </p>
        <div className="mt-5 flex flex-wrap gap-3">
          <ButtonLink href="/" variant="secondary">
            Home
          </ButtonLink>
          <Button variant="dark" onClick={signOut}>
            Sign in with another account
          </Button>
        </div>
      </Notice>
    );
  }

  return <>{children(me.data)}</>;
}

function Loading({ dark }: { dark: boolean }) {
  return (
    <div
      role="status"
      className={cx(
        "flex min-h-screen items-center justify-center",
        dark ? "bg-night text-slate-300" : "text-slate-600",
      )}
    >
      <span
        aria-hidden="true"
        className="mr-3 size-5 animate-spin rounded-full border-2 border-current border-t-transparent"
      />
      Loading your account
    </div>
  );
}

function Notice({ dark, title, children }: { dark: boolean; title: string; children: ReactNode }) {
  return (
    <div className={cx("flex min-h-screen items-center justify-center px-6", dark && "bg-night")}>
      <div className={cx("max-w-md", dark ? "text-slate-300" : "text-slate-600")}>
        <h1 className={cx("text-2xl font-bold", dark ? "text-slate-50" : "text-slate-900")}>
          {title}
        </h1>
        <div className="mt-3">{children}</div>
      </div>
    </div>
  );
}
