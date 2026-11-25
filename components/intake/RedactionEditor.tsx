"use client";

import { type PointerEvent, useRef, useState } from "react";
import { Button } from "@/components/ui/Button";
import { isUsefulRect, normalizeRect, type Rect } from "@/lib/intake/image";

const MAX_ZOOM = 4;
const clampZoom = (z: number) => Math.min(MAX_ZOOM, Math.max(1, z));

/** Name stickers and printed labels sit at the edges of films and strips. */
const BANDS: { label: string; rect: Rect }[] = [
  { label: "Cover top edge", rect: { x: 0, y: 0, w: 1, h: 0.12 } },
  { label: "Cover bottom edge", rect: { x: 0, y: 0.88, w: 1, h: 0.12 } },
];

export interface RedactionEditorProps {
  src: string;
  name: string;
  boxes: readonly Rect[];
  onChange(boxes: Rect[]): void;
  checked: boolean;
  onCheckedChange(checked: boolean): void;
}

/**
 * Lets the facility paint black boxes over anything personal in an image.
 * Boxes are drawn by dragging with one finger or the mouse; two fingers pinch
 * to zoom and move around a small phone photo. The edge buttons cover the
 * usual label spots without a mouse. The facility must confirm it looked
 * before sending.
 */
export function RedactionEditor({
  src,
  name,
  boxes,
  onChange,
  checked,
  onCheckedChange,
}: RedactionEditorProps) {
  const frame = useRef<HTMLDivElement>(null);
  const viewport = useRef<HTMLDivElement>(null);
  const [start, setStart] = useState<{ x: number; y: number } | null>(null);
  const [draft, setDraft] = useState<Rect | null>(null);
  const [zoom, setZoom] = useState(1);
  const touches = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number; mid: { x: number; y: number } } | null>(null);

  const spread = () => {
    const [a, b] = [...touches.current.values()];
    if (!a || !b) return null;
    return {
      dist: Math.hypot(a.x - b.x, a.y - b.y) || 1,
      mid: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    };
  };

  const point = (e: PointerEvent) => {
    const box = frame.current?.getBoundingClientRect();
    if (!box || box.width === 0 || box.height === 0) return null;
    return { x: (e.clientX - box.left) / box.width, y: (e.clientY - box.top) / box.height };
  };

  const down = (e: PointerEvent<HTMLDivElement>) => {
    touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (touches.current.size === 2) {
      // A second finger means zoom, never a box.
      const s = spread();
      pinch.current = s && { ...s, zoom };
      setStart(null);
      setDraft(null);
      return;
    }
    if (touches.current.size > 2) return;
    const p = point(e);
    if (!p) return;
    setStart(p);
    setDraft(normalizeRect(p.x, p.y, p.x, p.y));
  };
  const move = (e: PointerEvent<HTMLDivElement>) => {
    if (touches.current.has(e.pointerId)) {
      touches.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    }
    const was = pinch.current;
    if (was) {
      const now = spread();
      if (!now) return;
      setZoom(clampZoom((was.zoom * now.dist) / was.dist));
      const view = viewport.current;
      if (view) {
        view.scrollLeft -= now.mid.x - was.mid.x;
        view.scrollTop -= now.mid.y - was.mid.y;
      }
      pinch.current = { ...was, mid: now.mid };
      return;
    }
    const p = start && point(e);
    if (start && p) setDraft(normalizeRect(start.x, start.y, p.x, p.y));
  };
  const up = (e: PointerEvent<HTMLDivElement>) => {
    touches.current.delete(e.pointerId);
    if (pinch.current) {
      if (touches.current.size === 0) pinch.current = null;
      return;
    }
    if (draft && isUsefulRect(draft)) {
      onChange([...boxes, draft]);
      onCheckedChange(false);
    }
    setStart(null);
    setDraft(null);
  };

  const add = (rect: Rect) => {
    onChange([...boxes, rect]);
    onCheckedChange(false);
  };

  return (
    <div>
      <div ref={viewport} className="max-h-[70vh] overflow-auto rounded-lg bg-viewer">
        <div
          ref={frame}
          role="img"
          aria-label={`${name}, ${boxes.length} area${boxes.length === 1 ? "" : "s"} covered`}
          className="relative cursor-crosshair touch-none select-none overflow-hidden"
          style={{ width: `${zoom * 100}%` }}
          onPointerDown={down}
          onPointerMove={move}
          onPointerUp={up}
          onPointerCancel={up}
        >
          {/* biome-ignore lint/performance/noImgElement: a local object URL, which next/image cannot optimise */}
          <img src={src} alt="" draggable={false} className="block h-auto w-full" />
          {[...boxes, ...(draft ? [draft] : [])].map((r, i) => (
            <span
              // biome-ignore lint/suspicious/noArrayIndexKey: boxes have no identity beyond their order
              key={i}
              data-testid="redaction"
              className="absolute bg-black ring-1 ring-teal-400"
              style={{
                left: `${r.x * 100}%`,
                top: `${r.y * 100}%`,
                width: `${r.w * 100}%`,
                height: `${r.h * 100}%`,
              }}
            />
          ))}
        </div>
      </div>
      <p className="mt-2 text-sm text-slate-600">
        Drag over a name, date of birth or hospital number to cover it. Pinch with two fingers to
        zoom in on small print.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        {BANDS.map((b) => (
          <Button key={b.label} variant="secondary" onClick={() => add(b.rect)}>
            {b.label}
          </Button>
        ))}
        <Button
          variant="ghost"
          disabled={boxes.length === 0}
          onClick={() => onChange(boxes.slice(0, -1))}
        >
          Undo
        </Button>
        <Button variant="ghost" disabled={boxes.length === 0} onClick={() => onChange([])}>
          Clear
        </Button>
        <Button
          variant="ghost"
          aria-label="Zoom out"
          disabled={zoom <= 1}
          onClick={() => setZoom((z) => clampZoom(z / 1.5))}
        >
          −
        </Button>
        <span className="self-center font-mono text-sm text-slate-600" aria-live="polite">
          {Math.round(zoom * 100)}%
        </span>
        <Button
          variant="ghost"
          aria-label="Zoom in"
          disabled={zoom >= MAX_ZOOM}
          onClick={() => setZoom((z) => clampZoom(z * 1.5))}
        >
          +
        </Button>
      </div>
      <label className="mt-4 flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-800">
        <input
          type="checkbox"
          className="mt-0.5 size-4 accent-teal-700"
          checked={checked}
          onChange={(e) => onCheckedChange(e.target.checked)}
        />
        I checked this image and nothing in it identifies the patient.
      </label>
    </div>
  );
}
