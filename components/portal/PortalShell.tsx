"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { LanguageSwitcher } from "@/components/ui/LanguageSwitcher";
import { Logo } from "@/components/ui/Logo";
import { useAuth } from "@/lib/auth/AuthProvider";
import { cx } from "@/lib/cx";
import { shortAddress } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

export interface NavItem {
  href: string;
  label: string;
  /** Matches nested routes too, e.g. /facility/cases/3 for Cases. */
  match?: (pathname: string) => boolean;
  count?: number;
}

export function isActive(item: NavItem, pathname: string): boolean {
  return item.match ? item.match(pathname) : pathname === item.href;
}

/** Side menu and content area shared by the facility and reader portals. */
export function PortalShell({
  label,
  items,
  name,
  detail,
  account,
  dark = false,
  children,
}: {
  label: string;
  items: NavItem[];
  name: string;
  detail: string;
  account: string;
  dark?: boolean;
  children: ReactNode;
}) {
  const pathname = usePathname();
  const { signOut } = useAuth();
  const { t } = useI18n();
  return (
    <div
      className={cx("flex min-h-screen flex-wrap", dark ? "bg-night text-slate-200" : "bg-ground")}
    >
      <nav
        aria-label={label}
        className={cx(
          "flex w-full flex-col gap-1 border-b px-4 py-6 md:w-[260px] md:border-r md:border-b-0",
          dark ? "border-night-line bg-night-raised" : "border-slate-200 bg-white",
        )}
      >
        <div className="flex items-center justify-between gap-2 px-2 pb-5">
          <Logo dark={dark} />
          <LanguageSwitcher dark={dark} />
        </div>
        <ul className="flex flex-wrap gap-1 md:flex-col">
          {items.map((item) => {
            const active = isActive(item, pathname);
            return (
              <li key={item.href}>
                <Link
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className={cx(
                    "flex min-h-11 items-center justify-between gap-3 rounded-lg px-3 font-medium",
                    dark
                      ? active
                        ? "bg-night-hover font-semibold text-slate-50"
                        : "text-slate-300 hover:bg-night-hover"
                      : active
                        ? "bg-teal-50 font-semibold text-teal-900"
                        : "text-slate-700 hover:bg-slate-100",
                  )}
                >
                  {item.label}
                  {item.count ? (
                    <span className="rounded-full bg-teal-400 px-2 text-xs font-bold text-teal-950">
                      {item.count}
                    </span>
                  ) : null}
                </Link>
              </li>
            );
          })}
        </ul>
        <div
          className={cx(
            "mt-auto border-t px-3 pt-4",
            dark ? "border-night-line" : "border-slate-200",
          )}
        >
          <p className={cx("text-sm font-semibold", dark ? "text-slate-50" : "text-slate-900")}>
            {name}
          </p>
          <p className={cx("mt-0.5 text-xs", dark ? "text-slate-400" : "text-slate-600")}>
            {detail} · <span className="font-mono">{shortAddress(account)}</span>
          </p>
          <button
            type="button"
            onClick={signOut}
            className={cx(
              "mt-2 min-h-11 text-sm font-semibold",
              dark ? "text-teal-300" : "text-teal-700",
            )}
          >
            {t("nav.signOut")}
          </button>
        </div>
      </nav>
      <main className="min-w-0 flex-[999_1_560px] px-5 py-8 sm:px-10">{children}</main>
    </div>
  );
}
