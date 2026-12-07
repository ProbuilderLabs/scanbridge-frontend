import { fireEvent, render, screen, within } from "@testing-library/react";
import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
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

describe("ImageStage measurements", () => {
  // jsdom lays nothing out, so the 200 × 100 image sits at 1:1 with its centre
  // on the stage's top left corner: screen (0, 0) is image pixel (100, 50).
  const big: Raster = { ...raster, width: 200, height: 100, data: new Float32Array(20000) };
  const drawWith = (from: [number, number], to: [number, number]) => {
    fireEvent.pointerDown(stage(), { button: 0, clientX: from[0], clientY: from[1], pointerId: 1 });
    fireEvent.pointerMove(stage(), { clientX: to[0], clientY: to[1], pointerId: 1 });
    fireEvent.pointerUp(stage(), { clientX: to[0], clientY: to[1], pointerId: 1 });
  };
  const click = (x: number, y: number) => {
    fireEvent.pointerDown(stage(), { button: 0, clientX: x, clientY: y, pointerId: 1 });
    fireEvent.pointerUp(stage(), { clientX: x, clientY: y, pointerId: 1 });
  };
  const panel = () => within(screen.getByRole("region", { name: "Measurements" }));

  beforeEach(() => localStorage.clear());

  it("measures a length in pixels, or in mm with the file's spacing", () => {
    const { unmount } = render(<ImageStage raster={big} frames={1} watermark="w" />);
    fireEvent.click(screen.getByRole("button", { name: "Length" }));
    expect(panel().getByText("No scale yet")).toBeInTheDocument();
    drawWith([0, 0], [30, 40]);
    expect(panel().getByLabelText("Name of Length 1")).toHaveValue("Length 1");
    expect(panel().getByText("50 px")).toBeInTheDocument();
    unmount();

    render(
      <ImageStage
        raster={{ ...big, spacing: { x: 0.5, y: 0.5, source: "patient" } }}
        frames={1}
        watermark="w"
      />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Length" }));
    drawWith([0, 0], [30, 40]);
    expect(panel().getByText("25.0 mm")).toBeInTheDocument();
    expect(panel().getByText("0.5 mm per pixel, from the file")).toBeInTheDocument();
  });

  it("measures an angle from three clicks and ignores a press that does not move", () => {
    render(<ImageStage raster={big} frames={1} watermark="w" />);
    fireEvent.click(screen.getByRole("button", { name: "Length" }));
    click(5, 5);
    expect(panel().getByText("No measurements on this image yet.")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Angle" }));
    click(10, 0);
    click(0, 0);
    click(0, 10);
    expect(panel().getByLabelText("Name of Angle 1")).toBeInTheDocument();
    expect(panel().getByText("90°")).toBeInTheDocument();
  });

  it("sets a scale from a drawn line, then reads ECG calipers in ms and bpm", () => {
    render(<ImageStage raster={big} frames={1} watermark="w" />);
    fireEvent.click(screen.getByRole("button", { name: "Set scale" }));
    drawWith([0, 0], [80, 0]);
    const form = within(screen.getByRole("form", { name: "Set the scale" }));
    fireEvent.change(form.getByLabelText("Known length (mm)"), { target: { value: "0" } });
    fireEvent.click(form.getByRole("button", { name: "Save scale" }));
    expect(form.getByRole("alert")).toHaveTextContent("more than 0");
    fireEvent.change(form.getByLabelText("Known length (mm)"), { target: { value: "20" } });
    fireEvent.click(form.getByRole("button", { name: "Save scale" }));
    expect(panel().getByText("0.25 mm per pixel, set by you")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Calipers" }));
    drawWith([0, 0], [80, 3]);
    expect(panel().getByText("800 ms · 75 bpm")).toBeInTheDocument();
    drawWith([0, 0], [2, -8]);
    expect(panel().getByText("0.20 mV")).toBeInTheDocument();

    fireEvent.click(panel().getByRole("button", { name: "Clear this scale" }));
    expect(panel().getByText("80 px")).toBeInTheDocument();
  });

  it("cancels a drawing with Escape", () => {
    render(<ImageStage raster={big} frames={1} watermark="w" />);
    fireEvent.click(screen.getByRole("button", { name: "Angle" }));
    click(10, 0);
    fireEvent.keyDown(stage(), { key: "Escape" });
    click(0, 0);
    expect(panel().getByText("No measurements on this image yet.")).toBeInTheDocument();
  });

  it("keeps measurements on the device and adds them to the report", () => {
    const onAdd = vi.fn();
    const measure = {
      storageKey: "scanbridge.measure.GREADER.7.1",
      image: 2,
      report: { targets: ["Lungs", "Pleura"], onAdd },
    };
    const { unmount } = render(
      <ImageStage raster={big} frames={1} watermark="w" measure={measure} />,
    );
    fireEvent.click(screen.getByRole("button", { name: "Length" }));
    drawWith([0, 0], [30, 40]);
    fireEvent.change(panel().getByLabelText("Name of Length 1"), {
      target: { value: "Effusion depth" },
    });
    fireEvent.change(panel().getByLabelText("Add to"), { target: { value: "Pleura" } });
    fireEvent.click(panel().getByRole("button", { name: "Add to report" }));
    expect(onAdd).toHaveBeenCalledWith("Pleura", "Effusion depth: 50 px (image 2)");
    expect(panel().getByRole("status")).toHaveTextContent("Effusion depth added to Pleura.");
    unmount();

    render(<ImageStage raster={big} frames={1} watermark="w" measure={measure} />);
    expect(panel().getByLabelText("Name of Effusion depth")).toBeInTheDocument();
    fireEvent.click(panel().getByRole("button", { name: "Delete Effusion depth" }));
    expect(screen.queryByRole("region", { name: "Measurements" })).toBeNull();
    expect(localStorage.getItem(measure.storageKey)).toBeNull();
  });
});
