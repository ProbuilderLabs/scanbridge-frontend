import type { ReactNode } from "react";
import {
  type Calibration,
  ECG_DEFAULTS,
  type MeasureKind,
  type Measurement,
  type Point,
  readout,
  type Scale,
} from "@/lib/viewer/measure";

const TEAL = "#2dd4bf";
const AMBER = "#fbbf24";
const TICK = 6;

/** What is being drawn right now; "calibrate" is the line for a new scale. */
export interface MeasureDraft {
  kind: MeasureKind | "calibrate";
  points: Point[];
}

/**
 * Draws measurements over the image in screen pixels, so lines stay thin and
 * labels stay readable at any zoom. It takes no pointer events.
 */
export function MeasureLayer({
  measurements,
  draft,
  place,
  scale,
  calibration,
}: {
  measurements: readonly Measurement[];
  draft: MeasureDraft | null;
  place: { scale: number; left: number; top: number };
  scale: Scale | null;
  calibration: Calibration | null;
}) {
  const screen = (p: Point): Point => ({
    x: place.left + p.x * place.scale,
    y: place.top + p.y * place.scale,
  });
  const ecg = calibration ?? ECG_DEFAULTS;

  const shape = (kind: MeasureDraft["kind"], points: Point[], label: string, key: string) => {
    const [a, b, c] = points.map(screen);
    if (!a || !b) return null;
    const color = kind === "calibrate" ? AMBER : TEAL;
    let body: ReactNode;
    let at: Point;
    let anchor: "start" | "end" = "start";
    if (kind === "angle") {
      body = (
        <>
          <polyline
            points={[a, b, c ?? b].map((p) => `${p.x},${p.y}`).join(" ")}
            fill="none"
            stroke={color}
            strokeWidth={1.5}
          />
          {c && <path d={arc(b, a, c, 18)} fill="none" stroke={AMBER} strokeWidth={1.5} />}
        </>
      );
      at = { x: b.x + 12, y: b.y - 12 };
    } else if (kind === "interval") {
      body = (
        <>
          <line x1={a.x} y1={a.y - 40} x2={a.x} y2={a.y + 40} stroke={color} strokeWidth={1.5} />
          <line x1={b.x} y1={a.y - 40} x2={b.x} y2={a.y + 40} stroke={color} strokeWidth={1.5} />
          <line x1={a.x} y1={a.y - 30} x2={b.x} y2={a.y - 30} stroke={color} strokeWidth={1.5} />
        </>
      );
      at = { x: Math.min(a.x, b.x), y: a.y - 38 };
    } else if (kind === "height") {
      body = (
        <>
          <line x1={a.x - 30} y1={a.y} x2={a.x + 30} y2={a.y} stroke={color} strokeWidth={1.5} />
          <line x1={a.x - 30} y1={b.y} x2={a.x + 30} y2={b.y} stroke={color} strokeWidth={1.5} />
          <line x1={a.x + 20} y1={a.y} x2={a.x + 20} y2={b.y} stroke={color} strokeWidth={1.5} />
        </>
      );
      at = { x: a.x + 36, y: (a.y + b.y) / 2 + 4 };
    } else {
      const [tx, ty] = normal(a, b);
      body = (
        <>
          <line
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke={color}
            strokeWidth={1.5}
            strokeDasharray={kind === "calibrate" ? "6 4" : undefined}
          />
          {[a, b].map((p, i) => (
            <line
              // biome-ignore lint/suspicious/noArrayIndexKey: always the two ends, in order.
              key={i}
              x1={p.x - tx * TICK}
              y1={p.y - ty * TICK}
              x2={p.x + tx * TICK}
              y2={p.y + ty * TICK}
              stroke={color}
              strokeWidth={1.5}
            />
          ))}
        </>
      );
      at = { x: (a.x + b.x) / 2 + tx * 12, y: (a.y + b.y) / 2 + ty * 12 + 4 };
      // A label left of the line ends at it rather than running across it.
      if (tx < -0.3) anchor = "end";
    }
    return (
      <g key={key} data-testid="measurement">
        {body}
        {[a, b, c].map(
          (p, i) =>
            // biome-ignore lint/suspicious/noArrayIndexKey: the points of one shape, in order.
            p && <circle key={i} cx={p.x} cy={p.y} r={3} fill={color} />,
        )}
        {label && (
          <text
            x={at.x}
            textAnchor={anchor}
            y={at.y}
            fill={kind === "calibrate" ? "#fef3c7" : "#ccfbf1"}
            stroke="#020617"
            strokeWidth={4}
            paintOrder="stroke"
            fontSize={13}
            fontFamily="var(--font-mono, monospace)"
          >
            {label}
          </text>
        )}
      </g>
    );
  };

  return (
    <svg
      aria-hidden="true"
      className="pointer-events-none absolute inset-0 h-full w-full overflow-visible"
    >
      {measurements.map((m) => shape(m.kind, m.points, readout(m, scale, ecg), m.id))}
      {draft &&
        shape(
          draft.kind,
          draft.points,
          draft.kind === "calibrate"
            ? ""
            : readout(
                { id: "draft", name: "", kind: draft.kind, points: draft.points },
                scale,
                ecg,
              ),
          "draft",
        )}
    </svg>
  );
}

/** Unit vector at right angles to a to b, for the end ticks and the label. */
function normal(a: Point, b: Point): [number, number] {
  const length = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return [-(b.y - a.y) / length, (b.x - a.x) / length];
}

/** The short arc at `corner` between its two arms. */
function arc(corner: Point, a: Point, b: Point, radius: number): string {
  const start = Math.atan2(a.y - corner.y, a.x - corner.x);
  const end = Math.atan2(b.y - corner.y, b.x - corner.x);
  let sweep = end - start;
  while (sweep > Math.PI) sweep -= 2 * Math.PI;
  while (sweep < -Math.PI) sweep += 2 * Math.PI;
  const x = (t: number) => corner.x + radius * Math.cos(t);
  const y = (t: number) => corner.y + radius * Math.sin(t);
  return `M${x(start)} ${y(start)} A${radius} ${radius} 0 0 ${sweep > 0 ? 1 : 0} ${x(start + sweep)} ${y(start + sweep)}`;
}
