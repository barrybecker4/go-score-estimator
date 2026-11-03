import { existsSync, readFileSync, readdirSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode } from 'jpeg-js';
import type { BoardSize, Stone } from '#lib/go/types';
import type { Quadrilateral } from './geometry/quad';
import { cornersOnImage, parseSavedCorners } from './saved-corners';

export type ExpectedBoard = {
  size: BoardSize;
  width: number;
  height: number;
  stones: Stone[][];
};

export const photoFixturesDir = fileURLToPath(
  new URL('../../../tests/fixtures/photos', import.meta.url)
);

// Auto-align misses the outline, or the warp clips the outer line so the comb
// cannot slide onto the labeled lattice. Disagreements stay skipped until a
// checked quadrilateral sits beside the photo.
export const savedCornerFixtures = [
  'card-9x9-partial-diagonal',
  'card-9x9-partial-rows',
  'card-19x19-lategame',
  'from-internet/card-9x9-partial-midgame-grass',
  'from-internet/img-9x9-complete',
  'from-internet/img-9x9-complete-small',
  'from-internet/plastic-19x19-almost-complete',
  'from-internet/wood-19-19-complete-easy-chinese',
  'from-internet/wood-19x19-almost-complete-flat',
  'from-internet/wood-19x19-almost-complete-newbie',
  'from-internet/wood-19x19-complete-angle-lighting',
  'from-internet/wood-19x19-complete-bad-lighting',
  'from-internet/wood-9x9-complete',
  'paper-19x19-partial-late',
  'paper-19x19-partial-opening',
  'wood-19x19-earlygame-uclib-dave',
  'wood-19x19-lategame-handmade',
  'wood-19x19-lategame-uclib-dave'
] as const;

// Geometry still wrong after checked corners. Keep them out of the labeling
// queue until the warp or comb is fixed; diagnose still scores them.
export const deferredDisagreementFixtures = [
  'from-internet/plastic-19x19-almost-complete',
  'from-internet/wood-19-19-complete-easy-chinese',
  'from-internet/wood-19x19-almost-complete-flat',
  'wood-19x19-earlygame-uclib-dave',
  'wood-19x19-lategame-uclib-dave'
] as const;

// classical readBoard still misses stones (or invents them) after auto-align or
// a checked quadrilateral. Exact photos.test skips these; diagnose still scores
// them. Drop a name once board.txt matches with no diffs.
export const imperfectPhotoFixtures = [
  ...deferredDisagreementFixtures,
  'card-19x19-lategame',
  'from-internet/img-9x9-complete-numbered-small',
  'from-internet/wood-13x13-early-game',
  'from-internet/wood-19x19-almost-complete-newbie',
  'from-internet/wood-19x19-complete-angle-lighting',
  'from-internet/wood-19x19-complete-bad-lighting',
  'paper-19x19-partial-late',
  'paper-19x19-partial-opening',
  'wood-19x19-counting-uclib-glare',
  // 'wood-19x19-earlygame-jaiying', // PASSED - removed from imperfect
  // 'wood-19x19-earlygame-oldboard', // PASSED - removed from imperfect
  // 'wood-19x19-earlygame-sherwood', // PASSED - removed from imperfect
  'wood-19x19-lategame-handmade',
  // 'wood-19x19-midgame-sherwood' // TEMP removed for testing
] as const;

export function loadSavedCorners(
  name: string,
  imageWidth: number,
  imageHeight: number
): Quadrilateral | null {
  const path = join(photoFixturesDir, `${name}.corners.json`);
  if (!existsSync(path)) return null;
  return cornersOnImage(
    parseSavedCorners(JSON.parse(readFileSync(path, 'utf8'))),
    imageWidth,
    imageHeight
  );
}

export function collectPhotoFixtures(directory = photoFixturesDir, prefix = ''): string[] {
  const names: string[] = [];
  for (const entry of readdirSync(directory, { withFileTypes: true })) {
    const relative = prefix ? `${prefix}/${entry.name}` : entry.name;
    if (entry.isDirectory()) {
      names.push(...collectPhotoFixtures(join(directory, entry.name), relative));
    } else if (photoExtension(entry.name)) {
      const stem = entry.name.replace(/\.(jpg|jpeg|png)$/, '');
      if (!existsSync(join(directory, `${stem}.board.txt`))) continue;
      names.push(prefix ? `${prefix}/${stem}` : stem);
    }
  }
  return names.sort();
}

export function loadPhotoFixture(name: string): ImageData {
  ensureImageData();
  const png = join(photoFixturesDir, `${name}.png`);
  if (existsSync(png)) return loadPng(png);
  const jpeg = ['.jpg', '.jpeg']
    .map((extension) => join(photoFixturesDir, `${name}${extension}`))
    .find((path) => existsSync(path));
  if (!jpeg) throw new Error(`${name}: image not found`);
  return loadJpeg(jpeg);
}

export function loadExpectedBoard(name: string): ExpectedBoard {
  const lines = readFileSync(join(photoFixturesDir, `${name}.board.txt`), 'utf8')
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

export function diffStones(actual: Stone[][], expected: Stone[][]): string[] {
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

export function ensureImageData(): void {
  if (typeof globalThis.ImageData !== 'undefined') return;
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

function photoExtension(filename: string): boolean {
  return /\.(jpg|jpeg|png)$/.test(filename);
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

function label(stone: Stone | undefined): string {
  if (stone === 'black') return 'B';
  if (stone === 'white') return 'W';
  if (stone == null) return '.';
  return String(stone);
}
