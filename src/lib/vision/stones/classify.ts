import { createBoard } from '#lib/go/board';
import type { Board, BoardSize, Point } from '#lib/go/types';
import { locateGrid, type LocatedGrid } from '../grid/locate';
import {
  lowContrast,
  median,
  readStones,
  sampleIntersection,
  type StoneFeatures,
  type StoneSample
} from './lightness';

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

  const labeled = readStones(features);
  const samples: StoneSample[][] = [];
  for (let y = 0; y < size; y += 1) samples.push(labeled.slice(y * size, (y + 1) * size));
  rescueBeigeWhites(features, samples, size);
  return samples;
}

// A white stone on beige paper can be only a few steps lighter than an empty
// intersection, while the paper stays much redder than the stone. The two
// colors only separate when most of the dim intersections are that red paper
// and the rest match the whites already found.
function rescueBeigeWhites(
  features: StoneFeatures[],
  samples: StoneSample[][],
  size: number
): void {
  const whites = features.filter((feature) => feature.contrast >= 15);
  if (whites.length < 4) return;
  const whiteMin = Math.min(...whites.map((feature) => feature.coolness));
  if (!(whiteMin < 0)) return;

  const dim = features
    .map((feature, index) => ({ feature, index }))
    .filter(({ feature }) => Math.abs(feature.contrast) < lowContrast);
  if (dim.length < 8) return;
  const sorted = dim.slice().sort((left, right) => left.feature.coolness - right.feature.coolness);
  let splitAt = 0;
  let widest = 0;
  for (let index = 1; index < sorted.length; index += 1) {
    const gap = sorted[index].feature.coolness - sorted[index - 1].feature.coolness;
    if (gap > widest) {
      widest = gap;
      splitAt = index;
    }
  }
  if (widest < 15 || splitAt < 4) return;
  const paper = sorted.slice(0, splitAt);
  const stones = sorted.slice(splitAt);
  if (paper.length <= stones.length) return;
  if (!(paper[paper.length - 1].feature.coolness < whiteMin - 20)) return;

  for (const point of stones) {
    if (point.feature.lightness < 60) continue;
    const y = Math.floor(point.index / size);
    const x = point.index - y * size;
    samples[y][x] = { stone: 'white', confidence: 0.86, features: point.feature };
  }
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
  const gaps: number[] = [];
  for (let index = 1; index < positions.length; index += 1) {
    gaps.push(Math.abs(positions[index] - positions[index - 1]));
  }
  // One bad interval, often the first, must not shrink the stone sample to a point.
  return median(gaps);
}
