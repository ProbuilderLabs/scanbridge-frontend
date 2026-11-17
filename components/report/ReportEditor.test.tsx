import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { type Draft, emptyDraft } from "@/lib/report/model";
import { ReportEditor, type SignState } from "./ReportEditor";

function Harness({
  modality = 1,
  onSign = vi.fn(),
  sign = { busy: false },
  locked = false,
  start = emptyDraft(modality),
}: {
  modality?: number;
  onSign?: () => void;
  sign?: SignState;
  locked?: boolean;
  start?: Draft;
}) {
  const [draft, setDraft] = useState(start);
  return (
    <ReportEditor
      modality={modality}
      draft={draft}
      onChange={setDraft}
      savedAt={new Date(2026, 11, 8, 10, 42)}
      onSign={onSign}
      sign={sign}
      locked={locked}
    />
  );
}

describe("ReportEditor", () => {
  it("lays out the X-ray template and the ECG template", () => {
    const { unmount } = render(<Harness />);
    expect(screen.getByLabelText("Pleura")).toBeInTheDocument();
    expect(screen.getByLabelText(/Impression/)).toHaveAttribute("aria-required", "true");
    unmount();
    render(<Harness modality={2} />);
    expect(screen.getByLabelText("QT and QTc")).toBeInTheDocument();
    expect(screen.getByLabelText("Technique")).toHaveAttribute(
      "placeholder",
      "e.g. 12 lead, 25 mm/s, 10 mm/mV",
    );
  });

  it("will not sign without an impression, then signs", () => {
    const onSign = vi.fn();
    render(<Harness onSign={onSign} />);
    fireEvent.click(screen.getByRole("button", { name: "Sign and submit" }));
    expect(screen.getByRole("alert")).toHaveTextContent("Write an impression.");
    expect(onSign).not.toHaveBeenCalled();

    fireEvent.change(screen.getByLabelText("Lungs"), { target: { value: "Clear." } });
    fireEvent.change(screen.getByLabelText(/Impression/), { target: { value: "Normal." } });
    expect(screen.queryByRole("alert")).toBeNull();
    expect(
      screen.getByText(/Left blank, and left out of the report: Pleura, Heart/),
    ).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sign and submit" }));
    expect(onSign).toHaveBeenCalledOnce();
  });

  it("marks a critical finding", () => {
    render(<Harness />);
    const box = screen.getByRole("checkbox", { name: /Critical finding/ });
    fireEvent.click(box);
    expect(box).toBeChecked();
  });

  it("counts characters near the limit", () => {
    render(<Harness />);
    fireEvent.change(screen.getByLabelText("Lungs"), { target: { value: "x".repeat(2001) } });
    expect(screen.getByText("2001 of 2000 characters")).toBeInTheDocument();
    expect(screen.getByLabelText("Lungs")).toHaveAccessibleDescription("2001 of 2000 characters");
  });

  it("shows progress and errors while signing, and nothing to edit once locked", () => {
    const { unmount } = render(
      <Harness sign={{ busy: true, label: "Confirm in your wallet", error: null }} />,
    );
    expect(screen.getByRole("button", { name: /Confirm in your wallet/ })).toBeDisabled();
    expect(screen.getByLabelText("Lungs")).toBeDisabled();
    expect(screen.getByRole("status")).toHaveTextContent("Draft saved on this device at");
    unmount();

    render(<Harness sign={{ busy: false, error: "Your wallet declined." }} />);
    expect(screen.getByRole("alert")).toHaveTextContent("Your wallet declined.");
  });

  it("is read only once the report is onchain", () => {
    render(<Harness locked start={{ ...emptyDraft(1), impression: "Done." }} />);
    expect(screen.getByLabelText(/Impression/)).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Sign and submit" })).toBeNull();
  });
});
