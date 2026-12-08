"use client";

import { type KeyboardEvent, type PointerEvent, useEffect, useRef, useState } from "react";
import { cx } from "@/lib/cx";
import {
  type Calibration,
  calibrate,
  caliperKind,
  type Measurement,
  nextName,
  type Point,
  pixelDistance,
  scaleFor,
  snapCaliper,
} from "@/lib/viewer/measure";
import { loadMeasures, saveMeasures } from "@/lib/viewer/measure-store";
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
import { type MeasureDraft, MeasureLayer } from "./MeasureLayer";
import { MeasurePanel, type MeasureTool, type ReportTarget, TOOL_HINT } from "./MeasurePanel";

type Tool = "window" | "pan" | MeasureTool;

export interface MeasureOptions {
  /** Where this image's measurements are kept on the device. */
  storageKey?: string;
  /** Which image of the study this is, counting from 1. */
  image: number;
  report?: ReportTarget;
}

const MEASURE_TOOLS: { tool: MeasureTool; label: string }[] = [
  { tool: "length", label: "Length" },
  { tool: "angle", label: "Angle" },
  { tool: "calipers", label: "Calipers" },
  { tool: "calibrate", label: "Set scale" },
];

/** Screen pixels a press must travel to count as a drag rather than a click. */
const DRAG_MIN = 4;

const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

const STEP_ZOOM = 1.25;
const PAN_STEP = 40;

/**
 * One image with window and level, zoom, pan, invert and measurements. Left
 * drag uses the chosen tool, middle drag always pans, the wheel zooms at the
 * cursor.
 */
export function ImageStage({
  raster,
  frames,
  watermark,
  measure = { image: 1 },
}: {
  raster: Raster;
  frames: number;
  watermark: string;
  measure?: MeasureOptions;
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
  const [stored] = useState(() =>
    measure.storageKey ? loadMeasures(measure.storageKey) : { measurements: [], calibration: null },
  );
  const [measurements, setMeasurements] = useState<Measurement[]>(stored.measurements);
  const [calibration, setCalibration] = useState<Calibration | null>(stored.calibration);
  const [draft, setDraft] = useState<MeasureDraft | null>(null);
  const [scaleLine, setScaleLine] = useState<[Point, Point] | null>(null);
  const firstSave = useRef(true);

  const image = { width: raster.width, height: raster.height };
  const place = placement(viewport, image, box);
  const scale = scaleFor(raster.spacing, calibration);
  const measuring = tool !== "window" && tool !== "pan";

  useEffect(() => {
    if (firstSave.current) {
      firstSave.current = false;
      return;
    }
    if (measure.storageKey) saveMeasures(measure.storageKey, { measurements, calibration });
  }, [measurements, calibration, measure.storageKey]);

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

  /** The image pixel under the pointer, kept inside the image. */
  const toImage = (event: PointerEvent<HTMLDivElement>): Point => {
    const rect = event.currentTarget.getBoundingClientRect();
    const clamp = (v: number, max: number) => Math.min(max, Math.max(0, v));
    return {
      x: clamp((event.clientX - rect.left - place.left) / place.scale, raster.width),
      y: clamp((event.clientY - rect.top - place.top) / place.scale, raster.height),
    };
  };

  const chooseTool = (next: Tool) => {
    setTool(next);
    setDraft(null);
  };

  /** Moves the last point of the shape being drawn to the pointer. */
  const follow = (shape: MeasureDraft, at: Point): MeasureDraft => {
    const points = shape.points.slice(0, -1);
    const first = points[0] ?? at;
    if (shape.kind === "interval" || shape.kind === "height")
      return { kind: caliperKind(first, at), points: [...points, snapCaliper(first, at)] };
    return { kind: shape.kind, points: [...points, at] };
  };

  const finish = (shape: MeasureDraft) => {
    setDraft(null);
    const [a, b] = shape.points;
    if (!a || !b || pixelDistance(a, b) * place.scale < DRAG_MIN) return;
    if (shape.kind === "calibrate") {
      setScaleLine([a, b]);
      return;
    }
    const kind = shape.kind;
    setMeasurements((list) => [
      ...list,
      { id: newId(), kind, name: nextName(kind, list), points: shape.points },
    ]);
  };

  const onMeasureDown = (event: PointerEvent<HTMLDivElement>) => {
    const at = toImage(event);
    if (tool === "angle" && draft) {
      // Each click fixes the point under the pointer; the third ends the angle.
      if (draft.points.length >= 3) finish(follow(draft, at));
      else setDraft({ ...draft, points: [...follow(draft, at).points, at] });
      return;
    }
    if (tool === "calibrate") setScaleLine(null);
    const kind = tool === "calipers" ? "interval" : (tool as MeasureDraft["kind"]);
    setDraft({ kind, points: [at, at] });
  };

  const onPointerDown = (event: PointerEvent<HTMLDivElement>) => {
    if (event.button !== 0 && event.button !== 1) return;
    event.preventDefault();
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (event.button === 0 && measuring) {
      drag.current = { x: event.clientX, y: event.clientY, tool, view, viewport };
      onMeasureDown(event);
      return;
    }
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
    // An angle follows the pointer between clicks, with no button held.
    if (draft && (start?.tool === tool || draft.kind === "angle")) {
      setDraft(follow(draft, toImage(event)));
      return;
    }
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

  const onPointerUp = (event: PointerEvent<HTMLDivElement>) => {
    const start = drag.current;
    drag.current = null;
    if (!draft || !start || start.tool !== tool) return;
    const at = toImage(event);
    if (draft.kind !== "angle") finish(follow(draft, at));
    // Dragging out the first arm of an angle fixes its corner on release.
    else if (
      draft.points.length === 2 &&
      Math.hypot(event.clientX - start.x, event.clientY - start.y) >= DRAG_MIN
    )
      setDraft({ ...draft, points: [...follow(draft, at).points, at] });
  };

  const saveScale = (knownMm: number, speed: number, gain: number) => {
    if (!scaleLine) return false;
    const mmPerPixel = calibrate(scaleLine[0], scaleLine[1], knownMm);
    if (!mmPerPixel) return false;
    setCalibration({ mmPerPixel, speed, gain });
    setScaleLine(null);
    return true;
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const arrows: Record<string, [number, number]> = {
      ArrowLeft: [-1, 0],
      ArrowRight: [1, 0],
      ArrowUp: [0, -1],
      ArrowDown: [0, 1],
    };
    const arrow = arrows[event.key];
    if (event.key === "Escape" && (draft || scaleLine)) {
      setDraft(null);
      setScaleLine(null);
    } else if (arrow) {
      if (tool === "pan" || measuring)
        setViewport((v) => panBy(v, arrow[0] * PAN_STEP, arrow[1] * PAN_STEP));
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
        <ToolButton pressed={tool === "window"} onClick={() => chooseTool("window")}>
          Window
        </ToolButton>
        <ToolButton pressed={tool === "pan"} onClick={() => chooseTool("pan")}>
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
        <span aria-hidden="true" className="mx-1 h-5 w-px bg-night-line" />
        {MEASURE_TOOLS.map((m) => (
          <ToolButton key={m.tool} pressed={tool === m.tool} onClick={() => chooseTool(m.tool)}>
            {m.label}
          </ToolButton>
        ))}
      </div>

      <div className="flex min-h-0 flex-1 flex-col 2xl:flex-row">
        <div
          ref={stage}
          // biome-ignore lint/a11y/noNoninteractiveTabindex: the stage takes keys for window, zoom and pan; every action also has a toolbar button.
          tabIndex={0}
          role="application"
          aria-roledescription="image viewer"
          aria-label={`Image, ${raster.width} by ${raster.height}. ${
            measuring
              ? `${TOOL_HINT[tool]} Arrow keys pan`
              : `Drag to ${tool === "window" ? "change window and level" : "pan"}. Arrow keys do the same`
          }, plus and minus zoom, I inverts, 0 resets.`}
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

          <MeasureLayer
            measurements={measurements}
            draft={
              draft ??
              (scaleLine ? { kind: "calibrate", points: [scaleLine[0], scaleLine[1]] } : null)
            }
            place={place}
            scale={scale}
            calibration={calibration}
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

        {(measuring || measurements.length > 0 || calibration) && (
          <MeasurePanel
            tool={measuring ? tool : null}
            measurements={measurements}
            scale={scale}
            spacing={raster.spacing}
            calibration={calibration}
            image={measure.image}
            pendingScale={scaleLine !== null}
            report={measure.report}
            onRename={(id, name) =>
              setMeasurements((list) => list.map((m) => (m.id === id ? { ...m, name } : m)))
            }
            onDelete={(id) => setMeasurements((list) => list.filter((m) => m.id !== id))}
            onClear={() => setMeasurements([])}
            onSaveScale={saveScale}
            onCancelScale={() => setScaleLine(null)}
            onClearScale={() => setCalibration(null)}
          />
        )}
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
