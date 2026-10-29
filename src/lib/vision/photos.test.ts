// @vitest-environment node

import { createRequire } from 'node:module';
import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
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

const fixtures = collectFixtures(fixturesDir);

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
      const image = loadFixture(name);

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

function collectFixtures(directory: string, prefix = ''): string[] {
  const names: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) names.push(...collectFixtures(join(directory, entry.name), relative));
    else if (entry.name.endsWith('.jpg') || entry.name.endsWith('.png')) {
      names.push(relative.replace(/\.(jpg|png)$/, ''));
    }
  }
  return names.sort();
}

function loadFixture(name: string): ImageData {
  const png = join(fixturesDir, `${name}.png`);
  if (existsSync(png)) return loadPng(png);
  return loadJpeg(join(fixturesDir, `${name}.jpg`));
}

function loadJpeg(path: string): ImageData {
  const raw = decode(readFileSync(path), { formatAsRGBA: true });
  return new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
}

function loadPng(path: string): ImageData {
  const buffer = readFileSync(path);
  if (buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error(`${path} is not a png`);
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  const parts: Buffer[] = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      if (data[8] !== 8 || data[9] !== 6 || data[12] !== 0) {
        throw new Error(`${path} is not an 8-bit RGBA png`);
      }
    } else if (type === 'IDAT') parts.push(data);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }

  const inflated = inflateSync(Buffer.concat(parts));
  const stride = width * 4;
  const pixels = new Uint8ClampedArray(width * height * 4);
  let source = 0;
  const previous = Buffer.alloc(stride);
  const current = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = inflated[source];
    source += 1;
    inflated.copy(current, 0, source, source + stride);
    source += stride;
    for (let index = 0; index < stride; index += 1) {
      const left = index >= 4 ? current[index - 4] : 0;
      const up = previous[index];
      const upLeft = index >= 4 ? previous[index - 4] : 0;
      let value = current[index];
      if (filter === 1) value += left;
      else if (filter === 2) value += up;
      else if (filter === 3) value += Math.floor((left + up) / 2);
      else if (filter === 4) value += paeth(left, up, upLeft);
      current[index] = value & 255;
    }
    pixels.set(current, y * stride);
    previous.set(current);
  }
  return new ImageData(pixels, width, height);
}

function paeth(left: number, up: number, upLeft: number): number {
  const estimate = left + up - upLeft;
  const leftDistance = Math.abs(estimate - left);
  const upDistance = Math.abs(estimate - up);
  const upLeftDistance = Math.abs(estimate - upLeft);
  if (leftDistance <= upDistance && leftDistance <= upLeftDistance) return left;
  if (upDistance <= upLeftDistance) return up;
  return upLeft;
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
