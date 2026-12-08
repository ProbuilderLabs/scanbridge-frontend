import { fireEvent, render, screen } from "@testing-library/react";
import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import type { Rect } from "@/lib/intake/image";
import { RedactionEditor } from "./RedactionEditor";

function Harness({ onBoxes = vi.fn() }: { onBoxes?: (b: Rect[]) => void }) {
  const [boxes, setBoxes] = useState<Rect[]>([]);
  const [checked, setChecked] = useState(true);
  return (
    <RedactionEditor
      src="blob:x"
      name="Image 2"
      boxes={boxes}
      onChange={(b) => {
        setBoxes(b);
        onBoxes(b);
      }}
      checked={checked}
      onCheckedChange={setChecked}
    />
  );
}

function frame() {
  const el = screen.getByRole("img", { name: /Image 2/ });
  el.getBoundingClientRect = () => ({ left: 100, top: 50, width: 200, height: 100 }) as DOMRect;
  return el;
}

describe("RedactionEditor", () => {
  it("draws a box where the facility drags, in fractions of the image", () => {
    const onBoxes = vi.fn();
    render(<Harness onBoxes={onBoxes} />);
    const el = frame();
    fireEvent.pointerDown(el, { clientX: 200, clientY: 60, pointerId: 1 });
    fireEvent.pointerMove(el, { clientX: 300, clientY: 100, pointerId: 1 });
    expect(screen.getAllByTestId("redaction")).toHaveLength(1);
    fireEvent.pointerUp(el, { pointerId: 1 });
    expect(onBoxes).toHaveBeenLastCalledWith([{ x: 0.5, y: 0.1, w: 0.5, h: 0.4 }]);
    expect(screen.getByRole("img", { name: "Image 2, 1 area covered" })).toBeInTheDocument();
  });

  it("drops stray clicks and asks for a fresh check after every change", () => {
    const onBoxes = vi.fn();
    render(<Harness onBoxes={onBoxes} />);
    const el = frame();
    fireEvent.pointerDown(el, { clientX: 200, clientY: 60, pointerId: 1 });
    fireEvent.pointerUp(el, { pointerId: 1 });
    expect(onBoxes).not.toHaveBeenCalled();
    expect(screen.getByRole("checkbox")).toBeChecked();

    fireEvent.click(screen.getByRole("button", { name: "Cover top edge" }));
    expect(screen.getByRole("checkbox")).not.toBeChecked();
  });

  it("covers the edges without a mouse and can undo and clear", () => {
    render(<Harness />);
    expect(screen.getByRole("button", { name: "Undo" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Cover top edge" }));
    fireEvent.click(screen.getByRole("button", { name: "Cover bottom edge" }));
    expect(screen.getAllByTestId("redaction")).toHaveLength(2);
    fireEvent.click(screen.getByRole("button", { name: "Undo" }));
    expect(screen.getAllByTestId("redaction")).toHaveLength(1);
    fireEvent.click(screen.getByRole("button", { name: "Clear" }));
    expect(screen.queryAllByTestId("redaction")).toHaveLength(0);
  });

  it("zooms with the buttons and with two fingers without drawing a box", () => {
    const onBoxes = vi.fn();
    render(<Harness onBoxes={onBoxes} />);
    expect(screen.getByRole("button", { name: "Zoom out" })).toBeDisabled();
    fireEvent.click(screen.getByRole("button", { name: "Zoom in" }));
    expect(screen.getByText("150%")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Zoom out" }));
    expect(screen.getByText("100%")).toBeInTheDocument();

    const el = frame();
    fireEvent.pointerDown(el, { clientX: 150, clientY: 100, pointerId: 1 });
    fireEvent.pointerDown(el, { clientX: 170, clientY: 100, pointerId: 2 });
    fireEvent.pointerMove(el, { clientX: 130, clientY: 100, pointerId: 1 });
    fireEvent.pointerMove(el, { clientX: 190, clientY: 100, pointerId: 2 });
    fireEvent.pointerUp(el, { pointerId: 1 });
    fireEvent.pointerUp(el, { pointerId: 2 });
    expect(screen.getByText("300%")).toBeInTheDocument();
    expect(onBoxes).not.toHaveBeenCalled();
    expect(screen.queryAllByTestId("redaction")).toHaveLength(0);
  });
});
