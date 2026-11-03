import type { BoardSize, Point } from '#lib/go/types';

export const DEFAULT_LOGICAL_SIZE = 1000;

export function boardMargin(s: number): number {
  return 0.05 * s;
}

export function cellSize(s: number, n: BoardSize): number {
  return (s - 2 * boardMargin(s)) / (n - 1);
}

export function pointToPixel(
  x: number,
  y: number,
  n: BoardSize,
  s: number = DEFAULT_LOGICAL_SIZE
): { cx: number; cy: number } {
  const m = boardMargin(s);
  const d = cellSize(s, n);
  return { cx: m + x * d, cy: m + y * d };
}

export function pixelToPoint(
  px: number,
  py: number,
  n: BoardSize,
  s: number = DEFAULT_LOGICAL_SIZE
): Point | null {
  if (px < 0 || py < 0 || px > s || py > s) return null;
  const m = boardMargin(s);
  const d = cellSize(s, n);
  const x = Math.round((px - m) / d);
  const y = Math.round((py - m) / d);
  if (x < 0 || y < 0 || x >= n || y >= n) return null;
  return { x, y };
}

export function hoshiPoints(n: BoardSize): Point[] {
  if (n === 9) {
    return [
      { x: 2, y: 2 },
      { x: 6, y: 2 },
      { x: 4, y: 4 },
      { x: 2, y: 6 },
      { x: 6, y: 6 }
    ];
  }
  if (n === 13) {
    return [
      { x: 3, y: 3 },
      { x: 9, y: 3 },
      { x: 6, y: 6 },
      { x: 3, y: 9 },
      { x: 9, y: 9 }
    ];
  }
  const stars = [3, 9, 15];
  const points: Point[] = [];
  for (const y of stars) for (const x of stars) points.push({ x, y });
  return points;
}

export function stoneRadius(d: number): number {
  return 0.47 * d;
}

export function hitRadius(d: number, n: BoardSize): number {
  return n === 9 ? (d * 11) / 20 : d * 0.5;
}

/**
 * Place a straightened board photo so its intersections match `pointToPixel`.
 * Vision samples assume n equal cells across the image (centers at (i+0.5)/n).
 */
export function photoOverlayRect(
  n: BoardSize,
  s: number = DEFAULT_LOGICAL_SIZE
): { x: number; y: number; width: number; height: number } {
  const m = boardMargin(s);
  const d = cellSize(s, n);
  const width = d * n;
  const x = m - d / 2;
  return { x, y: x, width, height: width };
}
