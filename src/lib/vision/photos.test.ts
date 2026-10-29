// @vitest-environment node

import { createRequire } from 'node:module';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CV } from '@techstark/opencv-js';
import { decode } from 'jpeg-js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { BoardSize, Stone } from '#lib/go/types';
import { alignPhoto } from './board/align';
import { detectBoardCorners } from './board/detect';
import { straightenedSide } from './geometry/quad';
import { readBoard } from './stones/classify';
import { warpBoard } from './warp';

const require = createRequire(import.meta.url);
const fixturesDir = fileURLToPath(new URL('../../../tests/fixtures/photos', import.meta.url));

type ExpectedBoard = {
  size: BoardSize;
  width: number;
  height: number;
  stones: Stone[][];
};

const fixtures = readdirSync(fixturesDir)
  .filter((name) => name.endsWith('.jpg'))
  .map((name) => name.replace(/\.jpg$/, ''))
  .sort();

let cv: CV;

beforeAll(async () => {
  if (typeof globalThis.ImageData === 'undefined') {
    globalThis.ImageData = class ImageData {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(data: Uint8ClampedArray, width: number, height: number) {
        this.data = data;
        this.width = width;
        this.height = height;
      }
    } as unknown as typeof globalThis.ImageData;
  }
  cv = await require('@techstark/opencv-js');
}, 30000);

describe('real board photo fixtures', () => {
  it.each(fixtures)(
    'reads %s',
    (name) => {
      const expected = loadExpected(name);
      const image = loadJpeg(name);

      expect(image.width).toBe(expected.width);
      expect(image.height).toBe(expected.height);
      expect(image.data.some((value, index) => index % 4 !== 3 && value !== 0)).toBe(true);

      const detected = detectBoardCorners(cv, image);
      const aligned = alignPhoto(image, detected);
      expect(aligned.found).toBe(true);

      const warped = warpBoard(cv, image, aligned.corners, straightenedSide);
      const read = readBoard(warped, expected.size);

      expect(read.size).toBe(expected.size);
      const actual = read.samples.map((row) => row.map((sample) => sample.stone));
      expect(diffStones(actual, expected.stones)).toEqual([]);
    },
    60000
  );
});

function loadJpeg(name: string): ImageData {
  const raw = decode(readFileSync(join(fixturesDir, `${name}.jpg`)), { formatAsRGBA: true });
  return new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
}

function loadExpected(name: string): ExpectedBoard {
  const lines = readFileSync(join(fixturesDir, `${name}.board.txt`), 'utf8')
    .trim()
    .split(/\r?\n/);
  const [sizeText, widthText, heightText] = lines[0].split(/\s+/);
  const size = Number(sizeText) as BoardSize;
  const width = Number(widthText);
  const height = Number(heightText);
  const rows = lines.slice(1);

  if (![9, 13, 19].includes(size)) throw new Error(`${name}: invalid size ${sizeText}`);
  if (rows.length !== size) throw new Error(`${name}: expected ${size} rows, got ${rows.length}`);
  if (rows.some((row) => row.length !== size)) {
    throw new Error(`${name}: every row must have ${size} characters`);
  }

  return {
    size,
    width,
    height,
    stones: rows.map((row) =>
      [...row].map((cell) => {
        if (cell === 'B') return 'black';
        if (cell === 'W') return 'white';
        if (cell === '.') return null;
        throw new Error(`${name}: invalid cell ${cell}`);
      })
    )
  };
}

function diffStones(actual: Stone[][], expected: Stone[][]): string[] {
  const diffs: string[] = [];
  for (let y = 0; y < expected.length; y += 1) {
    for (let x = 0; x < expected[y].length; x += 1) {
      if (actual[y]?.[x] !== expected[y][x]) {
        diffs.push(`${x},${y}: expected ${label(expected[y][x])}, got ${label(actual[y]?.[x])}`);
      }
    }
  }
  return diffs;
}

function label(stone: Stone | undefined): string {
  if (stone === 'black') return 'B';
  if (stone === 'white') return 'W';
  if (stone == null) return '.';
  return String(stone);
}
