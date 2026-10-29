import { createBoard, updateStone } from '#lib/go/board';
import type { BoardSize, Stone } from '#lib/go/types';
import { describe, expect, it } from 'vitest';
import {
  classifyBoard,
  intersectionCenter,
  lowConfidenceThreshold,
  recognitionBoard
} from './stones/classify';

function classScores(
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

const wood: [number, number, number] = [210, 164, 90];
const black: [number, number, number] = [18, 18, 18];
const white: [number, number, number] = [246, 246, 246];
const lineColor: [number, number, number] = [48, 32, 18];
const ambiguous: [number, number, number] = [150, 135, 115];

describe('stone classification', () => {
  it('reads black, white, and empty intersections from a synthetic board', () => {
    const size: BoardSize = 9;
    const side = 576;
    const expected = emptyStones(size);
    expected[2][1] = 'black';
    expected[2][4] = 'white';
    expected[6][6] = 'black';
    expected[7][3] = 'white';
    const image = renderBoard(size, side, expected);

    const samples = classifyBoard(image, size);
    const actual = samples.map((row) => row.map((sample) => sample.stone));
    const scores = classScores(actual, expected);

    expect(actual[2][1]).toBe('black');
    expect(actual[2][4]).toBe('white');
    expect(actual[0][0]).toBeNull();
    expect(scores.black.precision).toBe(1);
    expect(scores.black.recall).toBe(1);
    expect(scores.white.precision).toBe(1);
    expect(scores.white.recall).toBe(1);
    expect(scores.empty.precision).toBe(1);
    expect(scores.empty.recall).toBe(1);
    expect(samples[2][1].confidence).toBeGreaterThanOrEqual(lowConfidenceThreshold);
    expect(samples[0][0].confidence).toBeGreaterThanOrEqual(lowConfidenceThreshold);
  });

  it('reads a white stone that is only slightly lighter than beige paper', () => {
    const size: BoardSize = 9;
    const side = 576;
    const expected = emptyStones(size);
    expected[1][4] = 'white';
    expected[4][4] = 'white';
    expected[6][2] = 'black';
    const image = renderBoard(size, side, expected, new Set(), [240, 214, 168], [236, 230, 214]);
    const spacing = side / size;
    const grid = {
      size,
      xs: Array.from({ length: size }, (_, index) => (index + 0.5) * spacing),
      ys: Array.from({ length: size }, (_, index) => (index + 0.5) * spacing)
    };

    const samples = classifyBoard(image, size, grid);

    expect(samples[1][4].features.contrast).toBeLessThan(10);
    expect(samples[1][4].stone).toBe('white');
    expect(samples[4][4].stone).toBe('white');
    expect(samples[6][2].stone).toBe('black');
    expect(samples[0][0].stone).toBeNull();
  });

  it('flags a point whose color sits between the stones and the wood', () => {
    const size: BoardSize = 9;
    const side = 576;
    const expected = emptyStones(size);
    expected[1][1] = 'black';
    expected[1][3] = 'white';
    expected[4][4] = 'black';
    const image = renderBoard(size, side, expected, new Set(['4,4']));

    const sample = classifyBoard(image, size)[4][4];

    expect(sample.confidence).toBeLessThan(lowConfidenceThreshold);
  });

  it('keeps a manual correction when recognition runs again', () => {
    const size: BoardSize = 9;
    const samples = classifyBoard(renderBoard(size, 576, emptyStones(size)), size);
    samples[1][1] = { ...samples[1][1], stone: 'black', confidence: 0.95 };
    samples[3][2] = { ...samples[3][2], stone: 'white', confidence: 0.4 };
    const corrected = updateStone(createBoard(size), { x: 1, y: 1 }, 'white');

    const first = recognitionBoard(createBoard(size), samples, new Set());
    const second = recognitionBoard(corrected, samples, new Set(['1,1']));

    expect(first.board.intersections[1][1]).toBe('black');
    expect(first.uncertain).toEqual([{ x: 2, y: 3 }]);
    expect(second.board.intersections[1][1]).toBe('white');
    expect(second.board.intersections[3][2]).toBe('white');
    expect(second.uncertain).toEqual([{ x: 2, y: 3 }]);
  });

  it('marks a 0.4 confidence point only when the cutoff is above 0.4', () => {
    const size: BoardSize = 9;
    const samples = classifyBoard(renderBoard(size, 576, emptyStones(size)), size);
    samples[3][2] = { ...samples[3][2], stone: 'white', confidence: 0.4 };

    const strict = recognitionBoard(createBoard(size), samples, new Set(), 0.5);
    const lenient = recognitionBoard(createBoard(size), samples, new Set(), 0.4);

    expect(strict.uncertain).toEqual([{ x: 2, y: 3 }]);
    expect(lenient.uncertain).toEqual([]);
  });
});

function emptyStones(size: number): Stone[][] {
  return Array.from({ length: size }, () => Array<Stone>(size).fill(null));
}

function renderBoard(
  size: BoardSize,
  side: number,
  stones: Stone[][],
  ambiguousPoints = new Set<string>(),
  paper: [number, number, number] = wood,
  whiteStone: [number, number, number] = white
): ImageData {
  const image = {
    width: side,
    height: side,
    data: new Uint8ClampedArray(side * side * 4),
    colorSpace: 'srgb'
  } as ImageData;
  fill(image, paper);
  const spacing = side / size;
  for (let index = 0; index < size; index += 1) {
    const position = intersectionCenter(size, index, 0, side, side).x;
    stroke(image, position, 0, position, side - 1, lineColor, 2);
    stroke(image, 0, position, side - 1, position, lineColor, 2);
  }
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const stone = stones[y][x];
      if (!stone && !ambiguousPoints.has(`${x},${y}`)) continue;
      const center = intersectionCenter(size, x, y, side, side);
      const color = ambiguousPoints.has(`${x},${y}`)
        ? ambiguous
        : stone === 'white'
          ? whiteStone
          : black;
      disk(image, center.x, center.y, spacing * 0.42, color);
    }
  }
  return image;
}

function fill(image: ImageData, color: [number, number, number]) {
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) paint(image, x, y, color);
  }
}

function disk(
  image: ImageData,
  centerX: number,
  centerY: number,
  radius: number,
  color: [number, number, number]
) {
  const minX = Math.max(0, Math.floor(centerX - radius));
  const maxX = Math.min(image.width - 1, Math.ceil(centerX + radius));
  const minY = Math.max(0, Math.floor(centerY - radius));
  const maxY = Math.min(image.height - 1, Math.ceil(centerY + radius));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (Math.hypot(x - centerX, y - centerY) <= radius) paint(image, x, y, color);
    }
  }
}

function stroke(
  image: ImageData,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: [number, number, number],
  width: number
) {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
  for (let step = 0; step <= steps; step += 1) {
    const x = x1 + ((x2 - x1) * step) / steps;
    const y = y1 + ((y2 - y1) * step) / steps;
    disk(image, x, y, width / 2, color);
  }
}

function paint(image: ImageData, x: number, y: number, color: [number, number, number]) {
  const offset = (y * image.width + x) * 4;
  image.data[offset] = color[0];
  image.data[offset + 1] = color[1];
  image.data[offset + 2] = color[2];
  image.data[offset + 3] = 255;
}
