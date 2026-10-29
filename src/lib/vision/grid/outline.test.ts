import { describe, expect, it } from 'vitest';
import type { Quadrilateral } from '../geometry/quad';
import type { LocatedGrid } from './locate';
import { cornersForBoard, gridOutline, gridRegionFromCorners } from './outline';

function lattice(
  originX: number,
  originY: number,
  spacingX: number,
  spacingY = spacingX,
  size: 9 | 13 | 19 = 9
): LocatedGrid {
  return {
    size,
    xs: Array.from({ length: size }, (_, index) => originX + index * spacingX),
    ys: Array.from({ length: size }, (_, index) => originY + index * spacingY)
  };
}

describe('gridOutline', () => {
  it('pads the outer lines by nine tenths of the average spacing', () => {
    expect(gridOutline(lattice(40, 40, 20))).toEqual([
      { x: 22, y: 22 },
      { x: 218, y: 22 },
      { x: 218, y: 218 },
      { x: 22, y: 218 }
    ]);
  });

  it('uses the average spacing when the axes differ', () => {
    const outline = gridOutline(lattice(10, 20, 10, 30));

    expect(outline[0]).toEqual({ x: -8, y: 2 });
    expect(outline[2]).toEqual({ x: 108, y: 278 });
  });
});

describe('gridRegionFromCorners', () => {
  it('insets the bounding box by three percent on each side', () => {
    const corners: Quadrilateral = [
      { x: 100, y: 0 },
      { x: 110, y: 80 },
      { x: 0, y: 10 },
      { x: 5, y: 90 }
    ];

    const region = gridRegionFromCorners(corners);

    expect(region.left).toBeCloseTo(3.3);
    expect(region.top).toBeCloseTo(2.7);
    expect(region.right).toBeCloseTo(106.7);
    expect(region.bottom).toBeCloseTo(87.3);
  });
});

describe('cornersForBoard', () => {
  const wood: Quadrilateral = [
    { x: 0, y: 0 },
    { x: 20, y: 0 },
    { x: 20, y: 20 },
    { x: 0, y: 20 }
  ];

  it('returns whichever outline is actually present', () => {
    const located = lattice(40, 40, 10);

    expect(cornersForBoard(null, null)).toBeNull();
    expect(cornersForBoard(null, wood)).toBe(wood);
    expect(cornersForBoard(located, null)).toEqual(gridOutline(located));
  });

  it('uses the grid outline when the wood quad does not cover the lattice', () => {
    const located = lattice(100, 100, 10);

    expect(cornersForBoard(located, wood)).toEqual(gridOutline(located));
  });

  it('keeps the grid outline when the wood quad is a single point', () => {
    const located = lattice(40, 40, 10);
    const collapsed: Quadrilateral = [
      { x: 50, y: 50 },
      { x: 50, y: 50 },
      { x: 50, y: 50 },
      { x: 50, y: 50 }
    ];

    expect(cornersForBoard(located, collapsed)).toEqual(gridOutline(located));
  });

  it('clips a grid outline that overruns a smaller wood quad', () => {
    const located = lattice(20, 20, 10);
    const smaller: Quadrilateral = [
      { x: 18, y: 18 },
      { x: 90, y: 18 },
      { x: 90, y: 90 },
      { x: 18, y: 90 }
    ];

    expect(cornersForBoard(located, smaller)).toEqual(smaller);
  });
});
