import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ModalityList } from "./ModalityList";

describe("ModalityList", () => {
  it("shows live modalities with what a facility can send", () => {
    render(<ModalityList />);
    expect(screen.getAllByText("Live now")).toHaveLength(2);
    expect(screen.getByText("Chest and limb X-ray")).toBeInTheDocument();
    expect(screen.getByText("DICOM, or a phone photo of the film")).toBeInTheDocument();
  });

  it("groups what comes next and later", () => {
    render(<ModalityList />);
    expect(screen.getByText("Ultrasound and Echocardiogram")).toBeInTheDocument();
    expect(screen.getByText(/Later: CT, MRI, Mammogram, EEG/)).toBeInTheDocument();
  });
});
