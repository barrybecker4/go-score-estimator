// @vitest-environment node

import { createRequire } from 'node:module';
import type { CV } from '@techstark/opencv-js';
import { beforeAll, describe, expect, it } from 'vitest';
import type { Quadrilateral } from '../geometry/quad';
import { woodBoardCorners } from './wood';

const require = createRequire(import.meta.url);
let cv: CV;

const wood: [number, number, number] = [196, 183, 128];
const background: [number, number, number] = [36, 48, 58];
const stone: [number, number, number] = [16, 16, 16];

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

describe('woodBoardCorners', () => {
  it('returns null when the wood-colored area is too small or broken into pieces', () => {
    expect(
      corners(200, 200, (x, y) => (x >= 40 && x < 55 && y >= 40 && y < 55 ? wood : background))
    ).toBeNull();
    expect(
      corners(200, 200, (x, y) => {
        const first = x >= 10 && x < 60 && y >= 10 && y < 60;
        const second = x >= 120 && x < 170 && y >= 120 && y < 170;
        return first || second ? wood : background;
      })
    ).toBeNull();
  });

  it('returns null for a long strip and for colors outside the wood range', () => {
    expect(
      corners(220, 220, (x, y) => (y >= 150 && y < 190 && x >= 10 && x < 210 ? wood : background))
    ).toBeNull();
    expect(
      corners(160, 160, (x, y) => (insideRect(x, y, 20, 20, 140, 140) ? [220, 20, 20] : background))
    ).toBeNull();
    expect(
      corners(160, 160, (x, y) =>
        insideRect(x, y, 20, 20, 140, 140) ? [245, 245, 245] : background
      )
    ).toBeNull();
  });

  it('finds an upright wooden rectangle', () => {
    const expected: Quadrilateral = [
      { x: 36, y: 28 },
      { x: 164, y: 28 },
      { x: 164, y: 150 },
      { x: 36, y: 150 }
    ];

    const found = corners(200, 180, (x, y) =>
      insideRect(x, y, 36, 28, 164, 150) ? wood : background
    );

    expect(found).not.toBeNull();
    expectNear(found!, expected, 8);
  });

  it('finds a board rotated in the photo', () => {
    const expected: Quadrilateral = [
      { x: 100, y: 40 },
      { x: 160, y: 100 },
      { x: 100, y: 160 },
      { x: 40, y: 100 }
    ];

    const found = corners(200, 200, (x, y) =>
      Math.abs(x - 100) + Math.abs(y - 100) <= 60 ? wood : background
    );

    expect(found).not.toBeNull();
    expectNear(found!, expected, 12);
  });

  it('keeps a corner that a stone covers', () => {
    const expected: Quadrilateral = [
      { x: 40, y: 32 },
      { x: 168, y: 32 },
      { x: 168, y: 148 },
      { x: 40, y: 148 }
    ];

    const found = corners(210, 190, (x, y) => {
      if (Math.hypot(x - 40, y - 32) <= 22) return stone;
      return insideRect(x, y, 40, 32, 168, 148) ? wood : background;
    });

    expect(found).not.toBeNull();
    expectNear(found!, expected, 8);
  });
});

function corners(
  width: number,
  height: number,
  colorAt: (x: number, y: number) => [number, number, number]
) {
  const image = new ImageData(new Uint8ClampedArray(width * height * 4), width, height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const [red, green, blue] = colorAt(x, y);
      const offset = (y * width + x) * 4;
      image.data[offset] = red;
      image.data[offset + 1] = green;
      image.data[offset + 2] = blue;
      image.data[offset + 3] = 255;
    }
  }
  const source = cv.matFromImageData(image);
  try {
    return woodBoardCorners(cv, source, width, height);
  } finally {
    source.delete();
  }
}

function insideRect(
  x: number,
  y: number,
  left: number,
  top: number,
  right: number,
  bottom: number
) {
  return x >= left && x < right && y >= top && y < bottom;
}

function expectNear(actual: Quadrilateral, expected: Quadrilateral, tolerance: number) {
  expected.forEach((corner, index) => {
    expect(Math.hypot(actual[index].x - corner.x, actual[index].y - corner.y)).toBeLessThan(
      tolerance
    );
  });
}
