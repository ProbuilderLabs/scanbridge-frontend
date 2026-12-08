import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import type { CriticalAlert } from "@/lib/api/schemas";
import { CriticalAlerts } from "./CriticalAlerts";

const alert = (caseId: string): CriticalAlert => ({
  caseId,
  modality: 1,
  urgency: "Stat",
  reportedAt: new Date("2026-12-08T02:40:00.000Z"),
});

describe("CriticalAlerts", () => {
  it("lists each unacknowledged critical finding with a link to its case", () => {
    render(<CriticalAlerts alerts={[alert("1050"), alert("1051")]} />);
    expect(screen.getByRole("alert")).toHaveTextContent("2 reports have critical findings");
    expect(screen.getByRole("link", { name: "Open case #1051" })).toHaveAttribute(
      "href",
      "/facility/cases/1051",
    );
    expect(screen.getAllByText(/Chest and limb X-ray, stat, reported/)).toHaveLength(2);
  });

  it("leaves out the case already open and disappears when nothing is left", () => {
    const { rerender } = render(
      <CriticalAlerts alerts={[alert("1050"), alert("1051")]} openCaseId="1050" />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("A report has a critical finding");
    expect(screen.queryByRole("link", { name: "Open case #1050" })).toBeNull();
    rerender(<CriticalAlerts alerts={[alert("1050")]} openCaseId="1050" />);
    expect(screen.queryByRole("alert")).toBeNull();
  });
});
