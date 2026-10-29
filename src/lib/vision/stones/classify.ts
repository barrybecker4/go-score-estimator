import { createBoard } from '#lib/go/board';
import type { Board, BoardSize, Point } from '#lib/go/types';
import { locateGrid, type LocatedGrid } from '../grid/locate';
import { judge, sampleIntersection, type StoneFeatures, type StoneSample } from './lightness';

export const lowConfidenceThreshold = 0.72;

export type { StoneFeatures, StoneSample };

export function intersectionCenter(
  size: number,
  x: number,
  y: number,
  width: number,
  height: number
): { x: number; y: number } {
  return { x: ((x + 0.5) * width) / size, y: ((y + 0.5) * height) / size };
}

export function classifyBoard(
  image: ImageData,
  size: BoardSize,
  grid?: LocatedGrid
): StoneSample[][] {
  const aligned = grid?.size === size ? grid : undefined;
  const spacing = aligned
    ? Math.min(gap(aligned.xs), gap(aligned.ys))
    : Math.min(image.width, image.height) / size;
  const features: StoneFeatures[] = [];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const center = aligned
        ? { x: aligned.xs[x], y: aligned.ys[y] }
        : intersectionCenter(size, x, y, image.width, image.height);
      features.push(sampleIntersection(image, center, spacing));
    }
  }

  const samples: StoneSample[][] = [];
  for (let y = 0; y < size; y += 1) {
    const row: StoneSample[] = [];
    for (let x = 0; x < size; x += 1) row.push(judge(features[y * size + x]));
    samples.push(row);
  }

  return samples;
}

export function readBoard(
  image: ImageData,
  fallbackSize: BoardSize
): { size: BoardSize; samples: StoneSample[][] } {
  const grid = locateGrid(image);
  const size = grid?.size ?? fallbackSize;
  return {
    size,
    samples: classifyBoard(image, size, grid?.size === size ? grid : undefined)
  };
}

export function uncertainPoints(
  confidence: readonly (readonly number[])[],
  manual: ReadonlySet<string>,
  threshold = lowConfidenceThreshold
): Point[] {
  const uncertain: Point[] = [];
  for (let y = 0; y < confidence.length; y += 1) {
    for (let x = 0; x < confidence[y].length; x += 1) {
      const key = `${x},${y}`;
      if (!manual.has(key) && confidence[y][x] < threshold) uncertain.push({ x, y });
    }
  }
  return uncertain;
}

export function recognitionBoard(
  current: Board,
  samples: StoneSample[][],
  manual: ReadonlySet<string>,
  threshold = lowConfidenceThreshold
): { board: Board; uncertain: Point[] } {
  if (samples.length !== current.size || samples.some((row) => row.length !== current.size)) {
    throw new Error('The recognized board does not match the selected size.');
  }

  const board = createBoard(current.size);
  for (let y = 0; y < current.size; y += 1) {
    for (let x = 0; x < current.size; x += 1) {
      const key = `${x},${y}`;
      const sample = samples[y][x];
      board.intersections[y][x] = manual.has(key) ? current.intersections[y][x] : sample.stone;
    }
  }
  return {
    board,
    uncertain: uncertainPoints(
      samples.map((row) => row.map((sample) => sample.confidence)),
      manual,
      threshold
    )
  };
}

function gap(positions: number[]): number {
  if (positions.length < 2) return 1;
  return positions[1] - positions[0];
}
