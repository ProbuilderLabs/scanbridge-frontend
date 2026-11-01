import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { StatusLabel, UrgencyBadge } from "./Badge";
import { Button, ButtonLink } from "./Button";
import { Stat } from "./Card";

describe("Button", () => {
  it("defaults to type button and disables while busy", () => {
    render(<Button busy>Upload</Button>);
    const button = screen.getByRole("button", { name: "Upload" });
    expect(button).toHaveAttribute("type", "button");
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
  });

  it("renders links as anchors", () => {
    render(<ButtonLink href="/facility">Open</ButtonLink>);
    expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/facility");
  });
});

describe("badges", () => {
  it("spells STAT in capitals", () => {
    render(<UrgencyBadge urgency="Stat" />);
    expect(screen.getByText("STAT")).toBeInTheDocument();
  });

  it("uses facility words for statuses", () => {
    render(<StatusLabel status="Claimed" />);
    expect(screen.getByText("Being read")).toBeInTheDocument();
  });
});

describe("Stat", () => {
  it("shows the value with its unit", () => {
    render(<Stat label="Held in escrow" value="79.00" unit="USDC" />);
    expect(screen.getByText("Held in escrow")).toBeInTheDocument();
    expect(screen.getByText("USDC")).toBeInTheDocument();
  });
});
