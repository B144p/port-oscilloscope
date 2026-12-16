import type { ScopeBox, ScopeDiagram, ScopeRef, ScopeStack } from "./parse";

/**
 * Pixel layout for a parsed scope diagram: box rectangles, edge paths and
 * text wrapping. Pure, so routing can be tested without a browser.
 */

/** One grid cell, in SVG user units (px at 1:1). */
export const CELL = 40;
/** Space between a box and its cell edges, so neighbours never touch. */
const INSET = 4;

/** Monospace glyph width as a share of the font size (the app's mono font). */
const GLYPH = 0.6;
export const TITLE_SIZE = 13;
export const TEXT_SIZE = 11;

export interface Rect {
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Route {
  /** SVG path data, from the source box edge to the target box edge. */
  d: string;
  /** Where the label goes: the middle of the path. */
  mid: Point;
  length: number;
  /** Direction of the segment the label sits on. */
  axis: "h" | "v";
  /** Length of that segment, to tell whether a label fits on it. */
  midLength: number;
}

export function canvasSize(diagram: ScopeDiagram) {
  return { width: diagram.cols * CELL, height: diagram.rows * CELL };
}

export function boxRect(box: ScopeBox): Rect {
  return {
    x: box.x * CELL + INSET,
    y: box.y * CELL + INSET,
    w: box.w * CELL - 2 * INSET,
    h: box.h * CELL - 2 * INSET,
  };
}

/** Row `row` of a stack: the title takes the first cell, each row one more. */
export function rowRect(stack: ScopeStack, row: number): Rect {
  const outer = boxRect(stack);
  return {
    x: outer.x + 6,
    // 1px below the cell line, 9px short of the next, so the last row
    // keeps a gap above the stack's own border (which is inset by 4).
    y: (stack.y + 1 + row) * CELL + 1,
    w: outer.w - 12,
    h: CELL - 9,
  };
}

export function refRect(diagram: ScopeDiagram, ref: ScopeRef): Rect {
  const box = diagram.boxes.find((b) => b.id === ref.id);
  if (!box) throw new Error(`unknown scope ref ${ref.id}`);
  return ref.row !== undefined && box.kind === "stack"
    ? rowRect(box, ref.row)
    : boxRect(box);
}

/** The shared span of two ranges, or undefined when it is under `min`. */
function overlap(a0: number, a1: number, b0: number, b1: number, min: number) {
  const lo = Math.max(a0, b0);
  const hi = Math.min(a1, b1);
  return hi - lo >= min ? (lo + hi) / 2 : undefined;
}

const round = (n: number) => Math.round(n * 10) / 10;

/**
 * Routes from the facing sides of two rectangles. Side by side (the wider
 * gap is horizontal) it leaves the right or left side; stacked, the
 * bottom or top. Where the boxes share a span the line is straight;
 * otherwise it bends twice at the halfway line (an elbow route).
 */
export function route(a: Rect, b: Rect): Route {
  const gapX = Math.max(b.x - (a.x + a.w), a.x - (b.x + b.w));
  const gapY = Math.max(b.y - (a.y + a.h), a.y - (b.y + b.h));

  let points: Point[];
  if (gapX >= gapY) {
    const right = b.x + b.w / 2 >= a.x + a.w / 2;
    const sx = right ? a.x + a.w : a.x;
    const ex = right ? b.x : b.x + b.w;
    const shared = overlap(a.y, a.y + a.h, b.y, b.y + b.h, 8);
    if (shared !== undefined) {
      points = [
        { x: sx, y: shared },
        { x: ex, y: shared },
      ];
    } else {
      const sy = a.y + a.h / 2;
      const ey = b.y + b.h / 2;
      const midX = (sx + ex) / 2;
      points = [
        { x: sx, y: sy },
        { x: midX, y: sy },
        { x: midX, y: ey },
        { x: ex, y: ey },
      ];
    }
  } else {
    const down = b.y + b.h / 2 >= a.y + a.h / 2;
    const sy = down ? a.y + a.h : a.y;
    const ey = down ? b.y : b.y + b.h;
    const shared = overlap(a.x, a.x + a.w, b.x, b.x + b.w, 8);
    if (shared !== undefined) {
      points = [
        { x: shared, y: sy },
        { x: shared, y: ey },
      ];
    } else {
      const sx = a.x + a.w / 2;
      const ex = b.x + b.w / 2;
      const midY = (sy + ey) / 2;
      points = [
        { x: sx, y: sy },
        { x: sx, y: midY },
        { x: ex, y: midY },
        { x: ex, y: ey },
      ];
    }
  }

  const d = points
    .map((p, i) => `${i ? "L" : "M"}${round(p.x)} ${round(p.y)}`)
    .join(" ");
  let length = 0;
  for (let i = 1; i < points.length; i++) {
    length +=
      Math.abs(points[i].x - points[i - 1].x) +
      Math.abs(points[i].y - points[i - 1].y);
  }
  // Two points: the centre. Four: the centre of the middle segment.
  const m0 = points[points.length === 2 ? 0 : 1];
  const m1 = points[points.length === 2 ? 1 : 2];
  return {
    d,
    mid: { x: (m0.x + m1.x) / 2, y: (m0.y + m1.y) / 2 },
    length,
    axis: m0.y === m1.y ? "h" : "v",
    midLength: Math.abs(m1.x - m0.x) + Math.abs(m1.y - m0.y),
  };
}

/**
 * Centre of an edge label. On the line when the segment is long enough;
 * otherwise beside it (above a horizontal line, right of a vertical one)
 * so the label never hides a short edge and its arrow.
 */
export function labelAnchor(r: Route, labelWidth: number): Point & { onLine: boolean } {
  if (r.axis === "h" ? r.midLength >= labelWidth + 24 : r.midLength >= 40) {
    return { ...r.mid, onLine: true };
  }
  return r.axis === "h"
    ? { x: r.mid.x, y: r.mid.y - 13, onLine: false }
    : { x: r.mid.x + labelWidth / 2 + 6, y: r.mid.y, onLine: false };
}

/** Rough text width for the mono font. */
export function textWidth(text: string, size: number) {
  return [...text].length * size * GLYPH;
}

/**
 * Word-wraps `text` into at most `maxLines` lines of `width` px. The last
 * line ends with "…" when the text does not fit.
 */
export function wrap(text: string, width: number, size: number, maxLines: number): string[] {
  const perLine = Math.max(1, Math.floor(width / (size * GLYPH)));
  const lines: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    const next = current ? `${current} ${word}` : word;
    if ([...next].length <= perLine) {
      current = next;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);

  // One long word can be wider than a line on its own: cut it.
  const clip = (line: string) => {
    const chars = [...line];
    return chars.length > perLine ? `${chars.slice(0, perLine - 1).join("")}…` : line;
  };
  if (lines.length <= maxLines) return lines.map(clip);
  const kept = lines.slice(0, Math.max(1, maxLines)).map(clip);
  const last = [...kept[kept.length - 1]];
  kept[kept.length - 1] = `${last.slice(0, Math.min(last.length, perLine - 1)).join("")}…`;
  return kept;
}
