// @vitest-environment node
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import type { CaseHistoryEntry } from "@/lib/api/schemas";
import { CaseTimeline, describeHistoryEntry } from "./CaseTimeline";

const TX_OPEN = "a".repeat(64);
const TX_PAID = "b".repeat(64);

describe("describeHistoryEntry", () => {
  it("maps known contract events to plain sentences and falls back to raw kind for unknown ones", () => {
    expect(
      describeHistoryEntry({
        type: "contract_event",
        kind: "case_opened",
        time: new Date("2026-12-08T10:00:00Z"),
        txHash: TX_OPEN,
      }),
    ).toBe("Case opened and escrowed on the contract");

    expect(
      describeHistoryEntry({
        type: "contract_event",
        kind: "custom_oracle_event",
        time: new Date("2026-12-08T10:00:00Z"),
        txHash: TX_OPEN,
      }),
    ).toBe("custom_oracle_event");
  });

  it("uses agent action reason when present and falls back to agent: decision", () => {
    expect(
      describeHistoryEntry({
        type: "agent_action",
        agent: "router",
        decision: "offer",
        reason: "Offered to 2 readers: Stat case, readers in daytime first",
        txHash: null,
        time: new Date("2026-12-08T10:05:00Z"),
      }),
    ).toBe("Offered to 2 readers: Stat case, readers in daytime first");

    expect(
      describeHistoryEntry({
        type: "agent_action",
        agent: "keeper",
        decision: "finalize",
        reason: "",
        txHash: TX_PAID,
        time: new Date("2026-12-08T12:00:00Z"),
      }),
    ).toBe("keeper: finalize");
  });
});

describe("CaseTimeline", () => {
  it("renders loading, empty, and error states with retry button", () => {
    const loadingHtml = renderToStaticMarkup(
      <CaseTimeline entries={undefined} isLoading={true} isError={false} />,
    );
    expect(loadingHtml).toContain("Loading case timeline");

    const emptyHtml = renderToStaticMarkup(
      <CaseTimeline entries={[]} isLoading={false} isError={false} />,
    );
    expect(emptyHtml).toContain("No timeline events recorded yet.");

    const errorHtml = renderToStaticMarkup(
      <CaseTimeline entries={undefined} isLoading={false} isError={true} onRetry={() => {}} />,
    );
    expect(errorHtml).toContain("Could not load case history.");
    expect(errorHtml).toContain("Try again");
  });

  it("renders contract events and agent actions with explorer links for 64-char tx hashes", () => {
    const entries: CaseHistoryEntry[] = [
      {
        type: "contract_event",
        kind: "case_opened",
        time: new Date("2026-12-08T10:00:00Z"),
        txHash: TX_OPEN,
      },
      {
        type: "agent_action",
        agent: "router",
        decision: "offer",
        reason: "Offered to 2 readers: Stat case, readers in daytime first",
        txHash: null,
        time: new Date("2026-12-08T10:05:00Z"),
      },
      {
        type: "contract_event",
        kind: "unexpected_new_event",
        time: new Date("2026-12-08T12:00:00Z"),
        txHash: TX_PAID,
      },
    ];

    const html = renderToStaticMarkup(
      <CaseTimeline entries={entries} isLoading={false} isError={false} />,
    );

    expect(html).toContain("Case opened and escrowed on the contract");
    expect(html).toContain("Offered to 2 readers: Stat case, readers in daytime first");
    expect(html).toContain("unexpected_new_event");
    expect(html).toContain(`https://stellar.expert/explorer/testnet/tx/${TX_OPEN}`);
    expect(html).toContain(`https://stellar.expert/explorer/testnet/tx/${TX_PAID}`);
  });
});
