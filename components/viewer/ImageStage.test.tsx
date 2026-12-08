import { fireEvent, render, screen } from "@testing-library/react";
import { beforeAll, describe, expect, it, vi } from "vitest";
import type { Raster } from "@/lib/viewer/raster";
import { ImageStage } from "./ImageStage";

beforeAll(() => {
  // jsdom has no canvas; drawing is covered by the render tests.
  vi.spyOn(HTMLCanvasElement.prototype, "getContext").mockReturnValue(null);
});

const raster: Raster = {
  width: 4,
  height: 2,
  channels: 1,
  data: new Float32Array(8),
  range: { min: 0, max: 4000 },
  window: { center: 2000, width: 1000 },
  inverted: false,
};

const setup = (frames = 1) =>
  render(<ImageStage raster={raster} frames={frames} watermark="Viewed by Dr Ama · GABC…WXYZ" />);
const readout = () => screen.getByTestId("window-readout").textContent;
const stage = () => screen.getByRole("application");

describe("ImageStage", () => {
  it("opens on the file's window with the watermark", () => {
    setup();
    expect(readout()).toBe("W 1000 L 2000");
    expect(screen.getAllByText("Viewed by Dr Ama · GABC…WXYZ")).toHaveLength(2);
    expect(screen.queryByText(/Frame 1 of/)).toBeNull();
  });

  it("changes window and level by dragging, and pans with the pan tool", () => {
    setup();
    fireEvent.pointerDown(stage(), { button: 0, clientX: 100, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(stage(), { clientX: 160, clientY: 70, pointerId: 1 });
    fireEvent.pointerUp(stage(), { pointerId: 1 });
    // 4000 values over a 600 pixel stage: 60 right widens by 400, 30 up lowers the level by 200.
    expect(readout()).toBe("W 1400 L 1800");

    fireEvent.click(screen.getByRole("button", { name: "Pan" }));
    expect(screen.getByRole("button", { name: "Pan" })).toHaveAttribute("aria-pressed", "true");
    fireEvent.pointerDown(stage(), { button: 0, clientX: 0, clientY: 0, pointerId: 1 });
    fireEvent.pointerMove(stage(), { clientX: 50, clientY: 50, pointerId: 1 });
    expect(readout()).toBe("W 1400 L 1800");
  });

  it("zooms, inverts and resets from the toolbar", () => {
    setup();
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByTestId("zoom-readout").textContent).toBe("1.25× fit");
    fireEvent.click(screen.getByRole("button", { name: "Invert" }));
    expect(screen.getByRole("button", { name: "Invert" })).toHaveAttribute("aria-pressed", "true");
    expect(readout()).toContain("inverted");
    fireEvent.click(screen.getByRole("button", { name: "Reset" }));
    expect(readout()).toBe("W 1000 L 2000");
    expect(screen.getByTestId("zoom-readout").textContent).toBe("1× fit");
  });

  it("does the same from the keyboard", () => {
    setup();
    fireEvent.keyDown(stage(), { key: "ArrowRight" });
    expect(readout()).toBe("W 1040 L 2000");
    fireEvent.keyDown(stage(), { key: "i" });
    expect(readout()).toContain("inverted");
    fireEvent.keyDown(stage(), { key: "+" });
    expect(screen.getByTestId("zoom-readout").textContent).toBe("1.25× fit");
    fireEvent.keyDown(stage(), { key: "0" });
    expect(readout()).toBe("W 1000 L 2000");
  });

  it("says when only the first frame is shown", () => {
    setup(3);
    expect(screen.getByText("Frame 1 of 3 shown")).toBeInTheDocument();
  });
});
