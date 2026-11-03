import { describe, expect, it } from 'vitest';
import type { BoardSize } from '#lib/go/types';
import {
  DEFAULT_LOGICAL_SIZE,
  boardMargin,
  cellSize,
  hitRadius,
  hoshiPoints,
  photoOverlayRect,
  pixelToPoint,
  pointToPixel,
  stoneRadius
} from './board-geometry';

describe('board geometry', () => {
  it('uses 5% margin and derived cell size', () => {
    const s = 1000;
    expect(boardMargin(s)).toBe(50);
    expect(cellSize(s, 9)).toBe((1000 - 100) / 8);
    expect(cellSize(s, 19)).toBe((1000 - 100) / 18);
  });

  it('defaults logical size to 1000', () => {
    expect(DEFAULT_LOGICAL_SIZE).toBe(1000);
    expect(pointToPixel(0, 0, 9)).toEqual(pointToPixel(0, 0, 9, 1000));
  });

  it.each([9, 13, 19] as BoardSize[])('round-trips corners and center on %s', (n) => {
    const s = 1000;
    const points = [
      { x: 0, y: 0 },
      { x: n - 1, y: 0 },
      { x: 0, y: n - 1 },
      { x: n - 1, y: n - 1 },
      { x: Math.floor(n / 2), y: Math.floor(n / 2) }
    ];
    for (const point of points) {
      const { cx, cy } = pointToPixel(point.x, point.y, n, s);
      expect(pixelToPoint(cx, cy, n, s)).toEqual(point);
    }
  });

  it('returns null for pixelToPoint outside the wood rect', () => {
    expect(pixelToPoint(-1, 500, 9, 1000)).toBeNull();
    expect(pixelToPoint(500, 1001, 9, 1000)).toBeNull();
  });

  it('lists standard hoshi for 9, 13, and 19', () => {
    expect(hoshiPoints(9)).toEqual([
      { x: 2, y: 2 },
      { x: 6, y: 2 },
      { x: 4, y: 4 },
      { x: 2, y: 6 },
      { x: 6, y: 6 }
    ]);
    expect(hoshiPoints(13)).toEqual([
      { x: 3, y: 3 },
      { x: 9, y: 3 },
      { x: 6, y: 6 },
      { x: 3, y: 9 },
      { x: 9, y: 9 }
    ]);
    expect(hoshiPoints(19)).toEqual([
      { x: 3, y: 3 },
      { x: 9, y: 3 },
      { x: 15, y: 3 },
      { x: 3, y: 9 },
      { x: 9, y: 9 },
      { x: 15, y: 9 },
      { x: 3, y: 15 },
      { x: 9, y: 15 },
      { x: 15, y: 15 }
    ]);
  });

  it('sizes stone and hit radii from the cell', () => {
    const d = 100;
    expect(stoneRadius(d)).toBe(47);
    expect(hitRadius(d, 9)).toBe(55);
    expect(hitRadius(d, 19)).toBe(50);
  });

  it('sizes the photo overlay so vision cell centers hit board intersections', () => {
    const s = 1000;
    const n = 19 as BoardSize;
    const rect = photoOverlayRect(n, s);
    const d = cellSize(s, n);
    expect(rect.width).toBeCloseTo(d * n);
    expect(rect.x).toBeCloseTo(boardMargin(s) - d / 2);
    // Outer and mid intersections land on photo sample centers.
    for (const x of [0, 9, 18]) {
      const { cx } = pointToPixel(x, 0, n, s);
      expect(rect.x + ((x + 0.5) / n) * rect.width).toBeCloseTo(cx);
    }
  });
});
