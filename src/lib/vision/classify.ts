import { createBoard } from '#lib/go/board';
import type { Board, BoardSize, Point, Stone } from '#lib/go/types';
import { locateGrid, type LocatedGrid } from './grid';

export const lowConfidenceThreshold = 0.72;
const lowContrast = 10;
const confidentContrast = 20;

export type StoneFeatures = {
  lightness: number;
  contrast: number;
  edgeDensity: number;
};

export type StoneSample = {
  stone: Stone;
  confidence: number;
  features: StoneFeatures;
};

export function intersectionCenter(
  size: number,
  x: number,
  y: number,
  width: number,
  height: number
): { x: number; y: number } {
  return { x: ((x + 0.5) * width) / size, y: ((y + 0.5) * height) / size };
}

function gap(positions: number[]): number {
  if (positions.length < 2) return 1;
  return positions[1] - positions[0];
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

export function sampleIntersection(
  image: ImageData,
  center: { x: number; y: number },
  spacing: number
): StoneFeatures {
  const diskRadius = spacing * 0.26;
  const lightness = median(lightnessValues(image, center, 0, diskRadius));
  const surround = median(woodPocketValues(image, center, spacing));
  return {
    lightness,
    contrast: lightness - surround,
    edgeDensity: edgeDensity(image, center, diskRadius)
  };
}

export function recognitionBoard(
  current: Board,
  samples: StoneSample[][],
  manual: ReadonlySet<string>
): { board: Board; uncertain: Point[] } {
  if (samples.length !== current.size || samples.some((row) => row.length !== current.size)) {
    throw new Error('The recognized board does not match the selected size.');
  }

  const board = createBoard(current.size);
  const uncertain: Point[] = [];
  for (let y = 0; y < current.size; y += 1) {
    for (let x = 0; x < current.size; x += 1) {
      const key = `${x},${y}`;
      const sample = samples[y][x];
      board.intersections[y][x] = manual.has(key) ? current.intersections[y][x] : sample.stone;
      if (!manual.has(key) && sample.confidence < lowConfidenceThreshold) uncertain.push({ x, y });
    }
  }
  return { board, uncertain };
}

export function classScores(
  actual: Stone[][],
  expected: Stone[][]
): Record<'black' | 'white' | 'empty', { precision: number; recall: number }> {
  const names = ['black', 'white', 'empty'] as const;
  return Object.fromEntries(
    names.map((name) => {
      const label = name === 'empty' ? null : name;
      let truePositive = 0;
      let predicted = 0;
      let actualCount = 0;
      for (let y = 0; y < expected.length; y += 1) {
        for (let x = 0; x < expected[y].length; x += 1) {
          if (actual[y][x] === label) predicted += 1;
          if (expected[y][x] === label) actualCount += 1;
          if (actual[y][x] === label && expected[y][x] === label) truePositive += 1;
        }
      }
      return [
        name,
        {
          precision: predicted === 0 ? 1 : truePositive / predicted,
          recall: actualCount === 0 ? 1 : truePositive / actualCount
        }
      ];
    })
  ) as Record<'black' | 'white' | 'empty', { precision: number; recall: number }>;
}

function judge(features: StoneFeatures): StoneSample {
  const magnitude = Math.abs(features.contrast);
  if (magnitude < lowContrast) return { stone: null, confidence: 0.92, features };
  return {
    stone: features.contrast < 0 ? 'black' : 'white',
    confidence: clamp((magnitude - lowContrast) / (confidentContrast - lowContrast)),
    features
  };
}

function woodPocketValues(
  image: ImageData,
  center: { x: number; y: number },
  spacing: number
): number[] {
  const offset = (spacing * 0.62) / Math.SQRT2;
  const radius = spacing * 0.08;
  const values: number[] = [];
  for (const horizontal of [-1, 1]) {
    for (const vertical of [-1, 1]) {
      values.push(
        ...lightnessValues(
          image,
          { x: center.x + horizontal * offset, y: center.y + vertical * offset },
          0,
          radius
        )
      );
    }
  }
  return values;
}

function lightnessValues(
  image: ImageData,
  center: { x: number; y: number },
  inner: number,
  outer: number
): number[] {
  const values: number[] = [];
  const minX = Math.max(0, Math.floor(center.x - outer));
  const maxX = Math.min(image.width - 1, Math.ceil(center.x + outer));
  const minY = Math.max(0, Math.floor(center.y - outer));
  const maxY = Math.min(image.height - 1, Math.ceil(center.y + outer));

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const distance = Math.hypot(x - center.x, y - center.y);
      if (distance < inner || distance > outer) continue;
      values.push(lightnessAt(image, x, y));
    }
  }
  return values;
}

function edgeDensity(image: ImageData, center: { x: number; y: number }, radius: number): number {
  let edges = 0;
  let count = 0;
  const minX = Math.max(1, Math.floor(center.x - radius));
  const maxX = Math.min(image.width - 2, Math.ceil(center.x + radius));
  const minY = Math.max(1, Math.floor(center.y - radius));
  const maxY = Math.min(image.height - 2, Math.ceil(center.y + radius));

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (Math.hypot(x - center.x, y - center.y) > radius) continue;
      const horizontal = lightnessAt(image, x + 1, y) - lightnessAt(image, x - 1, y);
      const vertical = lightnessAt(image, x, y + 1) - lightnessAt(image, x, y - 1);
      count += 1;
      if (Math.hypot(horizontal, vertical) > 18) edges += 1;
    }
  }
  return count === 0 ? 0 : edges / count;
}

function lightnessAt(image: ImageData, x: number, y: number): number {
  const offset = (y * image.width + x) * 4;
  return rgbLightness(image.data[offset], image.data[offset + 1], image.data[offset + 2]);
}

function rgbLightness(red: number, green: number, blue: number): number {
  const channel = (value: number) => {
    const scaled = value / 255;
    return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  const y = channel(red) * 0.2126 + channel(green) * 0.7152 + channel(blue) * 0.0722;
  const f = y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116;
  return 116 * f - 16;
}

function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}
