"use client";

import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import { defaultView, dragWindow, type Raster, render, type View } from "@/lib/viewer/raster";
import {
  actualPercent,
  FIT,
  panBy,
  placement,
  type Size,
  type Viewport,
  zoomAt,
} from "@/lib/viewer/viewport";

type Tool = "window" | "pan";

const STEP_ZOOM = 1.25;
const PAN_STEP = 40;

/**
 * One image with window and level, zoom, pan and invert. Left drag uses the
 * chosen tool, middle drag always pans, the wheel zooms at the cursor.
 */
export function ImageStage({
  raster,
  frames,
  watermark,
}: {
  raster: Raster;
  frames: number;
  watermark: string;
}) {
  const [view, setView] = useState<View>(() => defaultView(raster));
  const [viewport, setViewport] = useState<Viewport>(FIT);
  const [tool, setTool] = useState<Tool>("window");
  const [box, setBox] = useState<Size>({ width: 0, height: 0 });
  const stage = useRef<HTMLDivElement>(null);
  const canvas = useRef<HTMLCanvasElement>(null);
  const drag = useRef<{
    x: number;
    y: number;
    tool: Tool;
    view: View;
    viewport: Viewport;
  } | null>(null);

  const image = { width: raster.width, height: raster.height };
  const place = placement(viewport, image, box);

  useEffect(() => {
    const element = stage.current;
    if (!element || typeof ResizeObserver === "undefined") return;
    const observer = new ResizeObserver(([entry]) => {
      if (entry) setBox({ width: entry.contentRect.width, height: entry.contentRect.height });
    });
    observer.observe(element);
    return () => observer.disconnect();
  }, []);

  // Draw at most once per frame while the window is being dragged.
  useEffect(() => {
    const context = canvas.current?.getContext("2d");
    if (!context) return;
    const frame = requestAnimationFrame(() => {
      const pixels = context.createImageData(raster.width, raster.height);
      render(raster, view, pixels.data);
      context.putImageData(pixels, 0, 0);
    });
    return () => cancelAnimationFrame(frame);
  }, [raster, view]);

  // React's wheel listener is passive, so the page would scroll as well.
  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = element.getBoundingClientRect();
      const at = {
        x: event.clientX - rect.left - rect.width / 2,
        y: event.clientY - rect.top - rect.height / 2,
      };
      setViewport((v) => zoomAt(v, Math.exp(-event.deltaY * 0.002), at));
    };
    element.addEventListener("wheel", onWheel, { passive: false });
    return () => element.removeEventListener("wheel", onWheel);
  }, []);

  const reset = () => {
    setView(defaultView(raster));
    setViewport(FIT);
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    drag.current = {
      x: event.clientX,
      y: event.clientY,
      tool: event.button === 1 ? "pan" : tool,
      view,
      viewport,
    };
  };

  const onPointerMove = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    if (!start) return;
    const dx = event.clientX - start.x;
    const dy = event.clientY - start.y;
    if (start.tool === "pan") setViewport(panBy(start.viewport, dx, dy));
    else
      setView({
        ...start.view,
        window: dragWindow(start.view.window, dx, dy, box.width || 600, raster.range),
      });
  };

  const onPointerUp = () => {
    drag.current = null;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const arrow = arrows[event.key];
    if (arrow) {
      if (tool === "pan") setViewport((v) => panBy(v, arrow[0] * PAN_STEP, arrow[1] * PAN_STEP));
      else
        setView((v) => ({
          ...v,
          window: dragWindow(v.window, arrow[0] * 10, arrow[1] * 10, 1000, raster.range),
        }));
    } else if (event.key === "+" || event.key === "=") setViewport((v) => zoomAt(v, STEP_ZOOM));
    else if (event.key === "-") setViewport((v) => zoomAt(v, 1 / STEP_ZOOM));
    else if (event.key === "0") reset();
    else if (event.key.toLowerCase() === "i") setView((v) => ({ ...v, invert: !v.invert }));
    else return;
    event.preventDefault();
  };

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div
        role="toolbar"
        aria-label="Image tools"
        className="flex flex-wrap items-center gap-1 border-b border-night-line bg-night-raised px-2 py-1.5"
      >
        <ToolButton pressed={tool === "window"} onClick={() => setTool("window")}>
          Window
        </ToolButton>
        <ToolButton pressed={tool === "pan"} onClick={() => setTool("pan")}>
          Pan
        </ToolButton>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-night-line" />
        <ToolButton onClick={() => setViewport((v) => zoomAt(v, 1 / STEP_ZOOM))}>
          Zoom out
        </ToolButton>
        <ToolButton onClick={() => setViewport((v) => zoomAt(v, STEP_ZOOM))}>Zoom in</ToolButton>
        <ToolButton onClick={() => setViewport(FIT)}>Fit</ToolButton>
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-night-line" />
        <ToolButton
          pressed={view.invert}
          onClick={() => setView((v) => ({ ...v, invert: !v.invert }))}
        >
          Invert
        </ToolButton>
        <ToolButton onClick={reset}>Reset</ToolButton>
      </div>

      <div
        ref={stage}
        // biome-ignore lint/a11y/noNoninteractiveTabindex: the stage takes keys for window, zoom and pan; every action also has a toolbar button.
        tabIndex={0}
        role="application"
        aria-roledescription="image viewer"
        aria-label={`Image, ${raster.width} by ${raster.height}. Drag to ${
          tool === "window" ? "change window and level" : "pan"
        }. Arrow keys do the same, plus and minus zoom, I inverts, 0 resets.`}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={onPointerUp}
        onPointerCancel={onPointerUp}
        onKeyDown={onKeyDown}
        className={cx(
          "relative min-h-0 flex-1 touch-none overflow-hidden bg-viewer outline-none select-none focus-visible:ring-2 focus-visible:ring-teal-400 focus-visible:ring-inset",
          tool === "pan" ? "cursor-grab" : "cursor-crosshair",
        )}
      >
        <canvas
          ref={canvas}
          width={raster.width}
          height={raster.height}
          className="absolute max-w-none"
          style={{
            width: place.width,
            height: place.height,
            left: place.left,
            top: place.top,
            imageRendering: place.scale > 2 ? "pixelated" : "auto",
          }}
        />

        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 flex items-center justify-center overflow-hidden"
        >
          <span className="-rotate-30 text-3xl font-semibold whitespace-nowrap text-white/[0.06]">
            {watermark}
          </span>
        </div>
        <p className="pointer-events-none absolute top-2 right-3 font-mono text-xs text-slate-400">
          {watermark}
        </p>
        {frames > 1 && (
          <p className="pointer-events-none absolute top-2 left-3 font-mono text-xs text-amber-300">
            Frame 1 of {frames} shown
          </p>
        )}
        <p
          data-testid="window-readout"
          className="pointer-events-none absolute bottom-2 left-3 font-mono text-xs text-slate-300"
        >
          W {Math.round(view.window.width)} L {Math.round(view.window.center)}
          {view.invert ? " · inverted" : ""}
        </p>
        <p
          data-testid="zoom-readout"
          className="pointer-events-none absolute right-3 bottom-2 font-mono text-xs text-slate-300"
        >
          {box.width ? `${actualPercent(viewport, image, box)}%` : `${viewport.zoom}× fit`}
        </p>
      </div>
    </div>
  );
}

function ToolButton({
  pressed,
  onClick,
  children,
}: {
  pressed?: boolean;
  onClick: () => void;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cx(
        "min-h-9 rounded-md px-3 text-sm font-medium",
        pressed ? "bg-teal-400 text-teal-950" : "text-slate-200 hover:bg-night-hover",
      )}
    >
      {children}
    </button>
  );
}
