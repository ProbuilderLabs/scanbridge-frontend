import { Stat } from "@/components/ui/Card";
import type { NetworkStats as Stats } from "@/lib/api/stats";
import { formatDuration, formatUsdc } from "@/lib/format";

/** The landing page's live figures. With no stats the tiles say so plainly. */
export function NetworkStats({ stats }: { stats: Stats | null }) {
  const dash = "—";
  return (
    <section aria-labelledby="network-heading" className="mx-auto max-w-6xl px-6 py-16 sm:px-8">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 id="network-heading" className="text-[32px] font-bold tracking-tight">
          The network right now
        </h2>
        <p className="text-sm text-slate-600">
          {stats
            ? "Read from the contracts by the indexer"
            : "Live figures are unavailable right now"}
        </p>
      </div>
      <div className="mt-7 grid grid-cols-[repeat(auto-fit,minmax(min(220px,100%),1fr))] gap-4">
        <Stat label="Cases read" value={stats ? stats.casesRead.toLocaleString("en") : dash} />
        <Stat
          label="Median turnaround"
          value={
            stats?.medianTurnaroundSeconds != null
              ? formatDuration(stats.medianTurnaroundSeconds)
              : dash
          }
        />
        <Stat
          label="Verified specialists"
          value={stats ? stats.verifiedReaders.toLocaleString("en") : dash}
        />
        <Stat
          label="Paid to specialists"
          value={stats ? formatUsdc(stats.paidToReaders) : dash}
          unit={stats ? "USDC" : undefined}
        />
      </div>
    </section>
  );
}
