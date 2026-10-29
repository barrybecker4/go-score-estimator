import type { Mat } from '@techstark/opencv-js';
import { describe, expect, it } from 'vitest';
import type { Quadrilateral } from '../geometry/quad';
import { cornersPastOcclusion, extendToBoardEdge, snapToBoundary, traceBoardEdges } from './edges';

const wood: [number, number, number] = [196, 150, 80];
const background: [number, number, number] = [20, 24, 28];
const stone: [number, number, number] = [16, 16, 16];

describe('snapToBoundary', () => {
  it('keeps each corner paired with its own nearest boundary point', () => {
    const corners: Quadrilateral = [
      { x: 40, y: 10 },
      { x: 90, y: 40 },
      { x: 60, y: 90 },
      { x: 10, y: 60 }
    ];
    const boundary = [
      { x: 42, y: 28 },
      { x: 88, y: 42 },
      { x: 58, y: 88 },
      { x: 8, y: 20 }
    ];

    expect(snapToBoundary(corners, boundary)).toEqual([
      { x: 42, y: 28 },
      { x: 88, y: 42 },
      { x: 58, y: 88 },
      { x: 8, y: 20 }
    ]);
  });

  it('returns the corners unchanged when the boundary is empty', () => {
    const corners: Quadrilateral = [
      { x: 1, y: 2 },
      { x: 8, y: 2 },
      { x: 8, y: 9 },
      { x: 1, y: 9 }
    ];

    expect(snapToBoundary(corners, [])).toEqual(corners);
  });
});

describe('extendToBoardEdge', () => {
  it('walks each corner toward the outer corner at the same index', () => {
    const snapped: Quadrilateral = [
      { x: 42, y: 28 },
      { x: 88, y: 42 },
      { x: 58, y: 88 },
      { x: 8, y: 20 }
    ];
    const outer: Quadrilateral = [
      { x: 40, y: 10 },
      { x: 90, y: 40 },
      { x: 60, y: 90 },
      { x: 10, y: 60 }
    ];

    const extended = extendToBoardEdge(solid(120, wood), snapped, outer);

    expect(extended[0]).toEqual({ x: 40, y: 12 });
    expect(extended[3]).toEqual({ x: 9, y: 36 });
  });

  it('stops at the last wood pixel before a stone or the image border', () => {
    const snapped: Quadrilateral = [
      { x: 10, y: 10 },
      { x: 10, y: 12 },
      { x: 12, y: 12 },
      { x: 12, y: 10 }
    ];
    const outer: Quadrilateral = [
      { x: 40, y: 10 },
      { x: 10, y: 12 },
      { x: 12, y: 12 },
      { x: 12, y: 10 }
    ];
    const blocked = mat(60, 30, (x, y) => (y === 10 && x <= 20 ? wood : background));

    expect(extendToBoardEdge(blocked, snapped, outer)[0]).toEqual({ x: 20, y: 10 });

    const nearBorder = mat(30, 30, () => wood);
    const leaving: Quadrilateral = [
      { x: 20, y: 10 },
      { x: 20, y: 12 },
      { x: 22, y: 12 },
      { x: 22, y: 10 }
    ];
    const outside: Quadrilateral = [
      { x: 100, y: 10 },
      { x: 20, y: 12 },
      { x: 22, y: 12 },
      { x: 22, y: 10 }
    ];
    expect(extendToBoardEdge(nearBorder, leaving, outside)[0]).toEqual({ x: 29, y: 10 });
  });

  it('leaves a corner that is already on the outer corner or outside the image', () => {
    const snapped: Quadrilateral = [
      { x: 5, y: 5 },
      { x: 5.4, y: 5 },
      { x: 6, y: 6 },
      { x: -4, y: 8 }
    ];
    const outer: Quadrilateral = [
      { x: 5.2, y: 5.2 },
      { x: 9, y: 5 },
      { x: 6, y: 6 },
      { x: 20, y: 8 }
    ];

    const extended = extendToBoardEdge(solid(30, wood), snapped, outer);

    expect(extended[0]).toEqual(snapped[0]);
    expect(extended[2]).toEqual(snapped[2]);
    expect(extended[3]).toEqual(snapped[3]);
  });
});

describe('traceBoardEdges', () => {
  it('returns null when an edge is too short to fit', () => {
    const tiny: Quadrilateral = [
      { x: 4, y: 4 },
      { x: 10, y: 4 },
      { x: 10, y: 10 },
      { x: 4, y: 10 }
    ];

    expect(traceBoardEdges(solid(30, wood), tiny)).toBeNull();
  });

  it('returns null when the photo has no wood along the outline', () => {
    const corners: Quadrilateral = [
      { x: 20, y: 20 },
      { x: 120, y: 20 },
      { x: 120, y: 100 },
      { x: 20, y: 100 }
    ];

    expect(traceBoardEdges(solid(140, background), corners)).toBeNull();
  });

  it('recovers a rectangle, including a corner hidden by a stone', () => {
    const corners: Quadrilateral = [
      { x: 20, y: 30 },
      { x: 159, y: 30 },
      { x: 159, y: 149 },
      { x: 20, y: 149 }
    ];
    const clean = mat(200, 180, (x, y) =>
      x >= 20 && x <= 159 && y >= 30 && y <= 149 ? wood : background
    );
    const covered = mat(200, 180, (x, y) => {
      if (Math.hypot(x - 20, y - 30) <= 22) return stone;
      return x >= 20 && x <= 159 && y >= 30 && y <= 149 ? wood : background;
    });

    for (const source of [clean, covered]) {
      const traced = traceBoardEdges(source, corners);
      expect(traced).not.toBeNull();
      corners.forEach((corner, index) => {
        expect(Math.hypot(traced![index].x - corner.x, traced![index].y - corner.y)).toBeLessThan(
          2
        );
      });
    }
  });

  it('recovers a slanted outline', () => {
    const corners: Quadrilateral = [
      { x: 30, y: 40 },
      { x: 150, y: 55 },
      { x: 140, y: 145 },
      { x: 24, y: 128 }
    ];
    const source = mat(180, 180, (x, y) => (insidePolygon(x, y, corners) ? wood : background));

    const traced = traceBoardEdges(source, corners);

    expect(traced).not.toBeNull();
    corners.forEach((corner, index) => {
      expect(Math.hypot(traced![index].x - corner.x, traced![index].y - corner.y)).toBeLessThan(3);
    });
  });
});

describe('cornersPastOcclusion', () => {
  const outer: Quadrilateral = [
    { x: 0, y: 0 },
    { x: 100, y: 0 },
    { x: 100, y: 100 },
    { x: 0, y: 100 }
  ];

  it('keeps the wood corner when the traced corner barely moves or leaves the board', () => {
    const onWood: Quadrilateral = [
      { x: 28, y: 28 },
      { x: 90, y: 10 },
      { x: 100, y: 100 },
      { x: 0, y: 100 }
    ];
    const traced: Quadrilateral = [
      { x: 20, y: 22 },
      { x: 40, y: 46 },
      { x: 100, y: 100 },
      { x: 0, y: 100 }
    ];

    expect(cornersPastOcclusion(onWood, traced, outer)).toEqual(onWood);
  });

  it('pulls a replaced corner three pixels toward the board center', () => {
    const onWood: Quadrilateral = [
      { x: 28, y: 28 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 }
    ];
    const traced: Quadrilateral = [
      { x: 6, y: 8 },
      { x: 100, y: 0 },
      { x: 100, y: 100 },
      { x: 0, y: 100 }
    ];

    const result = cornersPastOcclusion(onWood, traced, outer);
    const length = Math.hypot(44, 42);

    expect(result[0].x).toBeCloseTo(6 + (44 * 3) / length, 5);
    expect(result[0].y).toBeCloseTo(8 + (42 * 3) / length, 5);
    expect(result[1]).toEqual(onWood[1]);
    expect(result[2]).toEqual(onWood[2]);
    expect(result[3]).toEqual(onWood[3]);
  });

  it('discards a traced outline that crosses itself', () => {
    const onWood: Quadrilateral = [
      { x: 14, y: 14 },
      { x: 36, y: 36 },
      { x: 36, y: 14 },
      { x: 14, y: 36 }
    ];
    const crossed: Quadrilateral = [
      { x: 0, y: 0 },
      { x: 50, y: 50 },
      { x: 50, y: 0 },
      { x: 0, y: 50 }
    ];

    expect(cornersPastOcclusion(onWood, crossed, crossed)).toEqual(onWood);
  });
});

function solid(side: number, color: [number, number, number]): Mat {
  return mat(side, side, () => color);
}

function mat(
  width: number,
  height: number,
  colorAt: (x: number, y: number) => [number, number, number]
): Mat {
  return {
    cols: width,
    rows: height,
    ucharPtr(y: number, x: number) {
      const [red, green, blue] = colorAt(x, y);
      return [red, green, blue, 255];
    }
  } as unknown as Mat;
}

function insidePolygon(
  x: number,
  y: number,
  polygon: readonly { x: number; y: number }[]
): boolean {
  let inside = false;
  for (let index = 0, previous = polygon.length - 1; index < polygon.length; previous = index++) {
    const current = polygon[index];
    const prior = polygon[previous];
    const crosses = current.y > y !== prior.y > y;
    if (
      crosses &&
      x < ((prior.x - current.x) * (y - current.y)) / (prior.y - current.y) + current.x
    ) {
      inside = !inside;
    }
  }
  return inside;
}
