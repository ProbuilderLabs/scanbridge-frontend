import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import type { MyOffer } from "@/lib/api/schemas";
import { makeCase, now } from "@/test/fixtures";
import { AvailabilitySwitch, localTime, zoneCity } from "./AvailabilitySwitch";
import { InProgress } from "./InProgress";
import { OfferCard } from "./OfferCard";

const offer = (over: Partial<MyOffer> = {}): MyOffer => ({
  caseId: "1050",
  modality: 1,
  jurisdiction: "NG",
  urgency: "Urgent",
  price: "240000000",
  claimBy: new Date(now.getTime() + 3_600_000),
  until: new Date(now.getTime() + 11 * 60_000 + 42_000),
  brief: { region: "Chest, PA", question: "Breathless after a fall. Pneumothorax?" },
  reportWindow: 4 * 3600,
  ...over,
});

describe("OfferCard", () => {
  it("shows what the reader earns, the question and both clocks", () => {
    const onClaim = vi.fn();
    render(<OfferCard offer={offer()} now={now} disabled={false} onClaim={onClaim} />);
    expect(
      screen.getByRole("heading", { name: "Chest and limb X-ray, Chest, PA" }),
    ).toBeInTheDocument();
    expect(screen.getByText("Breathless after a fall. Pneumothorax?")).toBeInTheDocument();
    expect(screen.getByText("21.60")).toBeInTheDocument();
    expect(screen.getByText("11:42")).toBeInTheDocument();
    expect(screen.getByText("4 h")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Claim case 1050" }));
    expect(onClaim).toHaveBeenCalled();
  });

  it("handles a missing brief, an unknown window and an ended offer", () => {
    render(
      <OfferCard
        offer={offer({ brief: null, reportWindow: null, until: new Date(now.getTime() - 1) })}
        now={now}
        disabled={false}
        onClaim={vi.fn()}
      />,
    );
    expect(screen.getByText("No clinical question was given.")).toBeInTheDocument();
    expect(screen.getByText("–")).toBeInTheDocument();
    expect(screen.getByText("Ended")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Claim/ })).toBeDisabled();
  });

  it("shows progress and the reason a claim failed", () => {
    const { rerender } = render(
      <OfferCard
        offer={offer()}
        now={now}
        disabled={false}
        state={{ busy: true, label: "Confirm in your wallet" }}
        onClaim={vi.fn()}
      />,
    );
    expect(screen.getByRole("button", { name: /Confirm in your wallet/ })).toBeDisabled();
    rerender(
      <OfferCard
        offer={offer()}
        now={now}
        disabled={false}
        state={{ busy: false, error: "Another reader claimed this case first." }}
        onClaim={vi.fn()}
      />,
    );
    expect(screen.getByRole("alert")).toHaveTextContent("Another reader claimed this case first.");
  });
});

describe("InProgress", () => {
  it("lists held cases soonest deadline first and flags the last hour", () => {
    render(
      <InProgress
        now={now}
        cases={[
          makeCase({
            id: "2",
            status: "Claimed",
            deadline: new Date(now.getTime() + 5 * 3_600_000),
          }),
          makeCase({ id: "1", status: "Claimed", deadline: new Date(now.getTime() + 20 * 60_000) }),
          makeCase({ id: "3", status: "Claimed", deadline: new Date(now.getTime() - 1000) }),
        ]}
      />,
    );
    const items = screen.getAllByRole("listitem").map((li) => li.textContent);
    expect(items[0]).toContain("#3");
    expect(items[0]).toContain("Report overdue");
    expect(items[1]).toContain("20:00 left");
    expect(items[2]).toContain("5 h 00 m left");
    expect(screen.getByRole("link", { name: "Open #1" })).toHaveAttribute(
      "href",
      "/reader/cases/1",
    );
  });
});

describe("AvailabilitySwitch", () => {
  it("toggles through a switch and shows the reader's local time", () => {
    const onChange = vi.fn();
    render(
      <AvailabilitySwitch
        available
        busy={false}
        error={null}
        now={now}
        timezone="Africa/Accra"
        onChange={onChange}
      />,
    );
    const toggle = screen.getByRole("switch", { name: "Available for new cases" });
    expect(toggle).toHaveAttribute("aria-checked", "true");
    expect(screen.getByText("12:00 in Accra")).toBeInTheDocument();
    fireEvent.click(toggle);
    expect(onChange).toHaveBeenCalledWith(false);
  });

  it("waits for the wallet and reports a failure", () => {
    render(
      <AvailabilitySwitch
        available={false}
        busy
        error="The registry refused the change."
        now={now}
        timezone="UTC"
        onChange={vi.fn()}
      />,
    );
    expect(screen.getByRole("switch")).toBeDisabled();
    expect(screen.getByText("Confirm in your wallet")).toBeInTheDocument();
    expect(screen.getByRole("alert")).toHaveTextContent("refused");
  });

  it("names zones and survives unknown ones", () => {
    expect(zoneCity("America/Port_of_Spain")).toBe("Port of Spain");
    expect(localTime(now, "Not/AZone")).toBeNull();
  });
});
