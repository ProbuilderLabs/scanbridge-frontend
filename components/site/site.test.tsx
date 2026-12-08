import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CaseLifecycle } from "./CaseLifecycle";
import { NetworkStats } from "./NetworkStats";

describe("NetworkStats", () => {
  it("formats live figures", () => {
    render(
      <NetworkStats
        stats={{
          casesRead: 1234,
          paidToReaders: "123450000000",
          medianTurnaroundSeconds: 38 * 60,
          verifiedReaders: 17,
        }}
      />,
    );
    expect(screen.getByText("1,234")).toBeInTheDocument();
    expect(screen.getByText("38 min")).toBeInTheDocument();
    expect(screen.getByText("12,345.00")).toBeInTheDocument();
    expect(screen.getByText("Read from the contracts by the indexer")).toBeInTheDocument();
  });

  it("shows dashes, not zeros, when the API is down", () => {
    render(<NetworkStats stats={null} />);
    expect(screen.getAllByText("—")).toHaveLength(4);
    expect(screen.getByText("Live figures are unavailable right now")).toBeInTheDocument();
  });

  it("shows a dash for turnaround before any case settles", () => {
    render(
      <NetworkStats
        stats={{
          casesRead: 0,
          paidToReaders: "0",
          medianTurnaroundSeconds: null,
          verifiedReaders: 2,
        }}
      />,
    );
    expect(screen.getAllByText("—")).toHaveLength(1);
  });
});

describe("CaseLifecycle", () => {
  it("walks one case from escrow to payout", () => {
    render(<CaseLifecycle />);
    expect(screen.getAllByRole("listitem").map((li) => li.querySelector("p")?.textContent)).toEqual(
      ["Funded in escrow", "Offered to 3 radiologists", "Report signed", "Paid on acceptance"],
    );
  });
});
