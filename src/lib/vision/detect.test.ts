// @vitest-environment node

import { createRequire } from 'node:module';
import type { CV } from '@techstark/opencv-js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { BoardSize, Stone } from '#lib/go/types';
import { classifyBoard } from './stones/classify';
import { detectBoardCorners } from './board/detect';
import { defaultCorners, warpSide, type Quadrilateral } from './geometry/quad';
import { warpBoard } from './warp';

const require = createRequire(import.meta.url);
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

describe('board photo fixtures', () => {
  it('finds a light board within 3% of the image dimensions and warps it square', () => {
    const width = 200;
    const height = 180;
    const expected = [
      { x: 40, y: 30 },
      { x: 160, y: 30 },
      { x: 160, y: 140 },
      { x: 40, y: 140 }
    ];
    const image = rectangleImage(width, height, expected[0], expected[2]);
    const detected = detectBoardCorners(cv, image);
    const tolerance = Math.max(width, height) * 0.03;

    expect(detected.confident).toBe(true);
    expected.forEach((corner, index) => {
      expect(Math.abs(detected.corners[index].x - corner.x)).toBeLessThanOrEqual(tolerance);
      expect(Math.abs(detected.corners[index].y - corner.y)).toBeLessThanOrEqual(tolerance);
    });

    const warped = warpBoard(cv, image, detected.corners, 64);
    expect(warped.width).toBe(64);
    expect(warped.height).toBe(64);
    expect(pixel(warped, 32, 32)).toBeGreaterThan(200);
  });

  it('reads stones after the aligned photo is warped', () => {
    const size: BoardSize = 9;
    const corners: Quadrilateral = [
      { x: 40, y: 30 },
      { x: 360, y: 30 },
      { x: 360, y: 330 },
      { x: 40, y: 330 }
    ];
    const stones = emptyStones(size);
    stones[2][1] = 'black';
    stones[6][4] = 'white';
    const image = boardPhoto(400, 360, corners, stones);
    const detected = detectBoardCorners(cv, image);

    expect(detected.confident).toBe(true);
    const samples = classifyBoard(warpBoard(cv, image, corners, warpSide(size)), size);

    expect(samples[2][1].stone).toBe('black');
    expect(samples[6][4].stone).toBe('white');
    expect(samples[0][0].stone).toBeNull();
    expect(samples[2][1].confidence).toBeGreaterThanOrEqual(0.72);
  });

  it('finds a wooden board from its color and keeps the corners on the board', () => {
    const width = 240;
    const height = 220;
    const board = [
      { x: 40, y: 30 },
      { x: 200, y: 30 },
      { x: 200, y: 190 },
      { x: 40, y: 190 }
    ] as const;
    const image = new ImageData(new Uint8ClampedArray(width * height * 4), width, height);
    fill(image, [161, 128, 121]);
    fillRect(image, board[0], board[2], [196, 183, 128]);
    disk(image, 90, 80, 16, [18, 18, 18]);
    disk(image, 140, 120, 16, [246, 246, 246]);

    const detected = detectBoardCorners(cv, image);
    expect(detected.confident).toBe(true);
    board.forEach((corner, index) => {
      expect(
        Math.hypot(detected.corners[index].x - corner.x, detected.corners[index].y - corner.y)
      ).toBeLessThan(12);
    });
  });

  it('falls back to an inset outline when the photo has no board', () => {
    const image = rectangleImage(120, 90, { x: 0, y: 0 }, { x: 0, y: 0 });

    expect(detectBoardCorners(cv, image)).toEqual({
      corners: defaultCorners(120, 90),
      confident: false
    });
  });
});

function rectangleImage(
  width: number,
  height: number,
  start: { x: number; y: number },
  end: { x: number; y: number }
): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside = x >= start.x && x < end.x && y >= start.y && y < end.y;
      const value = inside ? 245 : 20;
      const offset = (y * width + x) * 4;
      data[offset] = value;
      data[offset + 1] = value;
      data[offset + 2] = value;
      data[offset + 3] = 255;
    }
  }
  return new ImageData(data, width, height);
}

function pixel(image: ImageData, x: number, y: number): number {
  return image.data[(y * image.width + x) * 4];
}

function emptyStones(size: number): Stone[][] {
  return Array.from({ length: size }, () => Array<Stone>(size).fill(null));
}

function boardPhoto(
  width: number,
  height: number,
  corners: Quadrilateral,
  stones: Stone[][]
): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  const image = new ImageData(data, width, height);
  const wood: [number, number, number] = [210, 164, 90];
  const line: [number, number, number] = [48, 32, 18];
  const colors: Record<'black' | 'white', [number, number, number]> = {
    black: [18, 18, 18],
    white: [246, 246, 246]
  };
  const left = corners[0].x;
  const top = corners[0].y;
  const right = corners[1].x;
  const bottom = corners[2].y;
  const size = stones.length;
  const spacing = Math.min((right - left) / size, (bottom - top) / size);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const inside = x >= left && x < right && y >= top && y < bottom;
      paint(image, x, y, inside ? wood : [20, 20, 20]);
    }
  }

  for (let index = 0; index < size; index += 1) {
    const horizontal = left + ((index + 0.5) * (right - left)) / size;
    const vertical = top + ((index + 0.5) * (bottom - top)) / size;
    stroke(image, horizontal, top, horizontal, bottom - 1, line);
    stroke(image, left, vertical, right - 1, vertical, line);
  }

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const stone = stones[y][x];
      if (!stone) continue;
      disk(
        image,
        left + ((x + 0.5) * (right - left)) / size,
        top + ((y + 0.5) * (bottom - top)) / size,
        spacing * 0.42,
        colors[stone]
      );
    }
  }

  return image;
}

function paint(image: ImageData, x: number, y: number, color: [number, number, number]) {
  const pixelX = Math.round(x);
  const pixelY = Math.round(y);
  if (pixelX < 0 || pixelY < 0 || pixelX >= image.width || pixelY >= image.height) return;
  const offset = (pixelY * image.width + pixelX) * 4;
  image.data[offset] = color[0];
  image.data[offset + 1] = color[1];
  image.data[offset + 2] = color[2];
  image.data[offset + 3] = 255;
}

function fill(image: ImageData, color: [number, number, number]) {
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) paint(image, x, y, color);
  }
}

function fillRect(
  image: ImageData,
  start: { x: number; y: number },
  end: { x: number; y: number },
  color: [number, number, number]
) {
  for (let y = start.y; y < end.y; y += 1) {
    for (let x = start.x; x < end.x; x += 1) paint(image, x, y, color);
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
  color: [number, number, number]
) {
  const steps = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
  for (let step = 0; step <= steps; step += 1) {
    paint(image, x1 + ((x2 - x1) * step) / steps, y1 + ((y2 - y1) * step) / steps, color);
  }
}
