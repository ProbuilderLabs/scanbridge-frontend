import Link from "next/link";
import { cx } from "@/lib/cx";

export function LogoMark({ dark = false, size = 28 }: { dark?: boolean; size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 28 28" aria-hidden="true">
      <rect width="28" height="28" rx="6" fill={dark ? "#14b8a6" : "#0f766e"} />
      <path
        d="M5 18c3-6 15-6 18 0M9 18v-3M14 18v-5M19 18v-3"
        stroke={dark ? "#0b1220" : "#ffffff"}
        strokeWidth="2"
        fill="none"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo({ dark = false, href = "/" }: { dark?: boolean; href?: string }) {
  return (
    <Link
      href={href}
      className={cx(
        "inline-flex items-center gap-2.5 text-lg font-bold no-underline",
        dark ? "text-slate-50" : "text-slate-900",
      )}
    >
      <LogoMark dark={dark} />
      ScanBridge
    </Link>
  );
}
