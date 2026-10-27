// @vitest-environment node

import { createRequire } from 'node:module';
import type { CV } from '@techstark/opencv-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { detectBoardCorners } from './corners';
import { defaultCorners } from './geometry';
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
