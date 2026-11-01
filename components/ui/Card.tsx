import type { ReactNode } from "react";
import { cx } from "@/lib/cx";

export function Card({
  dark = false,
  className,
  children,
}: {
  dark?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      className={cx(
        "rounded-xl border",
        dark ? "border-night-line bg-night-raised" : "border-slate-200 bg-white",
        className,
      )}
    >
      {children}
    </div>
  );
}

/** A labelled figure, such as money held in escrow. */
export function Stat({
  label,
  value,
  unit,
  dark = false,
}: {
  label: string;
  value: ReactNode;
  unit?: string;
  dark?: boolean;
}) {
  return (
    <Card dark={dark} className="p-5">
      <p className={cx("text-sm", dark ? "text-slate-400" : "text-slate-600")}>{label}</p>
      <p className={cx("mt-1.5 font-mono text-[26px]", dark ? "text-slate-50" : "text-slate-900")}>
        {value}
        {unit && (
          <span className={cx("ml-1.5 text-sm", dark ? "text-slate-400" : "text-slate-600")}>
            {unit}
          </span>
        )}
      </p>
    </Card>
  );
}
