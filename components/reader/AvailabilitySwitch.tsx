import { cx } from "@/lib/cx";

/** "Africa/Accra" -> "Accra"; an unknown zone shows nothing. */
export function zoneCity(timezone: string): string {
  return timezone.split("/").pop()?.replaceAll("_", " ") ?? timezone;
}

export function localTime(now: Date, timezone: string): string | null {
  try {
    return new Intl.DateTimeFormat("en-GB", {
      hour: "2-digit",
      minute: "2-digit",
      timeZone: timezone,
    }).format(now);
  } catch {
    return null;
  }
}

/**
 * Whether new offers come in. Changing it is a registry transaction the
 * reader signs, so the switch shows progress and a failure.
 */
export function AvailabilitySwitch({
  available,
  busy,
  error,
  now,
  timezone,
  onChange,
}: {
  available: boolean;
  busy: boolean;
  error: string | null;
  now: Date;
  timezone: string;
  onChange(next: boolean): void;
}) {
  const time = localTime(now, timezone);
  return (
    <div className="text-right">
      <div className="flex items-center gap-3">
        <button
          type="button"
          role="switch"
          aria-checked={available}
          aria-busy={busy || undefined}
          disabled={busy}
          onClick={() => onChange(!available)}
          className={cx(
            "relative h-7 w-12 rounded-full transition-colors disabled:opacity-60",
            available ? "bg-teal-400" : "bg-slate-600",
          )}
        >
          <span className="sr-only">Available for new cases</span>
          <span
            aria-hidden="true"
            className={cx(
              "absolute top-1 size-5 rounded-full bg-white transition-all",
              available ? "left-6" : "left-1",
            )}
          />
        </button>
        <span className="font-semibold text-slate-50">
          {busy ? "Confirm in your wallet" : available ? "Available" : "Not taking cases"}
        </span>
        {time && (
          <span className="font-mono text-sm text-slate-400">
            {time} in {zoneCity(timezone)}
          </span>
        )}
      </div>
      {error && (
        <p role="alert" className="mt-2 text-sm text-red-300">
          {error}
        </p>
      )}
    </div>
  );
}
