"use client";

import { useEffect, useState } from "react";
import { cx } from "@/lib/cx";
import { explorerTxUrl } from "@/lib/network";

const COPIED_RESET_MS = 2_000;

export function shortenHash(value: string): string {
  return value.length > 10 ? `${value.slice(0, 4)}…${value.slice(-4)}` : value;
}

export interface HashProps {
  /** Full hash value to shorten, copy, and optionally link to the explorer. */
  value: string;
  /** Transaction hashes link to the network explorer when available; report hashes do not. */
  kind?: "tx" | "report";
  /** Optional explorer base URL override (pass null to simulate a local network). */
  explorer?: string | null;
  /** Dark surface styling (e.g. reader workstation & earnings). */
  dark?: boolean;
  /** Accessible label for the explorer link (defaults to shortened hash). */
  linkLabel?: string;
  /** Accessible label for the copy button (defaults to "Copy hash"). */
  copyLabel?: string;
  className?: string;
}

export function Hash({
  value,
  kind = "tx",
  explorer,
  dark = false,
  linkLabel,
  copyLabel = "Copy hash",
  className,
}: HashProps) {
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), COPIED_RESET_MS);
    return () => clearTimeout(timer);
  }, [copied]);

  const short = shortenHash(value);
  const url = kind === "tx" ? explorerTxUrl(value, explorer) : null;

  async function handleCopy() {
    try {
      await navigator.clipboard?.writeText(value);
      setCopied(true);
    } catch {
      // Clipboard API may be unavailable in restricted contexts; fail silently.
    }
  }

  return (
    <span className={cx("inline-flex items-center gap-1.5 font-mono text-[13px]", className)}>
      {url ? (
        <a
          href={url}
          target="_blank"
          rel="noreferrer"
          title={value}
          aria-label={linkLabel ?? `View transaction ${short} on explorer`}
          className={cx(
            "underline-offset-2 hover:underline focus-visible:outline-2 focus-visible:outline-offset-2",
            dark
              ? "text-teal-300 hover:text-teal-200 focus-visible:outline-teal-400"
              : "text-teal-700 hover:text-teal-800 focus-visible:outline-teal-700",
          )}
        >
          {short}
        </a>
      ) : (
        <span title={value} className={dark ? "text-slate-300" : "text-slate-700"}>
          {short}
        </span>
      )}
      <button
        type="button"
        onClick={handleCopy}
        aria-label={copied ? "Copied" : copyLabel}
        className={cx(
          "rounded px-1.5 py-0.5 font-sans text-xs font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2",
          dark
            ? "bg-slate-800 text-slate-300 hover:bg-slate-700 hover:text-slate-100 focus-visible:outline-teal-400"
            : "bg-slate-100 text-slate-600 hover:bg-slate-200 hover:text-slate-900 focus-visible:outline-teal-700",
        )}
      >
        {copied ? "Copied" : "Copy"}
      </button>
      <span role="status" aria-live="polite" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </span>
  );
}
