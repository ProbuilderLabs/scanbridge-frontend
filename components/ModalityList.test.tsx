import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { ModalityList } from "./ModalityList";

describe("ModalityList", () => {
  it("lists every modality with its specialist", () => {
    render(<ModalityList />);
    expect(screen.getAllByRole("listitem")).toHaveLength(8);
    expect(screen.getByText("X-ray")).toBeInTheDocument();
    expect(screen.getByText("Neurologist")).toBeInTheDocument();
    expect(screen.getAllByText("First release")).toHaveLength(2);
  });
});
