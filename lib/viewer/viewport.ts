// Zoom and pan for the viewer. Zoom is relative to "fit": 1 shows the whole
// image in the box. Pan is in screen pixels from the centred position.

export interface Size {
  width: number;
  height: number;
}

export interface Viewport {
  zoom: number;
  x: number;
  y: number;
}

export const MIN_ZOOM = 0.5;
export const MAX_ZOOM = 16;
export const FIT: Viewport = { zoom: 1, x: 0, y: 0 };

const clampZoom = (zoom: number) => Math.min(MAX_ZOOM, Math.max(MIN_ZOOM, zoom));

/** Screen pixels per image pixel when the image fits the box. */
export function fitScale(image: Size, box: Size): number {
  if (!image.width || !image.height || !box.width || !box.height) return 1;
  return Math.min(box.width / image.width, box.height / image.height);
}

/**
 * Zooms by `factor` keeping the image point under `at` still. `at` is in
 * screen pixels from the centre of the box; omit it to zoom on the centre.
 */
export function zoomAt(view: Viewport, factor: number, at = { x: 0, y: 0 }): Viewport {
  const zoom = clampZoom(view.zoom * factor);
  const k = zoom / view.zoom;
  return { zoom, x: at.x - k * (at.x - view.x), y: at.y - k * (at.y - view.y) };
}

export function panBy(view: Viewport, dx: number, dy: number): Viewport {
  return { ...view, x: view.x + dx, y: view.y + dy };
}

/** Where to draw the image: its on screen size and top left corner in the box. */
export function placement(view: Viewport, image: Size, box: Size) {
  const scale = fitScale(image, box) * view.zoom;
  const width = image.width * scale;
  const height = image.height * scale;
  return {
    scale,
    width,
    height,
    left: (box.width - width) / 2 + view.x,
    top: (box.height - height) / 2 + view.y,
  };
}

/** Zoom as people read it: 100% is one image pixel per screen pixel. */
export function actualPercent(view: Viewport, image: Size, box: Size): number {
  return Math.round(fitScale(image, box) * view.zoom * 100);
}
