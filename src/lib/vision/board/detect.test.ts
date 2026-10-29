// @vitest-environment node

import { createRequire } from 'node:module';
import type { CV } from '@techstark/opencv-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { detectBoardCorners } from './detect';
import { defaultCorners, type Quadrilateral } from '../geometry/quad';

const require = createRequire(import.meta.url);
let cv: CV;

const wood: [number, number, number] = [196, 183, 128];
const bright: [number, number, number] = [236, 236, 236];
const background: [number, number, number] = [16, 16, 18];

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

describe('detectBoardCorners', () => {
  it('prefers a wooden board over a larger bright frame', () => {
    const image = blank(200, 200, background);
    fillRect(image, 10, 10, 190, 190, bright);
    fillRect(image, 50, 50, 150, 150, wood);

    const detected = detectBoardCorners(cv, image);

    expect(detected.confident).toBe(true);
    expectNear(
      detected.corners,
      [
        { x: 50, y: 50 },
        { x: 150, y: 50 },
        { x: 150, y: 150 },
        { x: 50, y: 150 }
      ],
      10
    );
  });

  it('falls back to a bright quadrilateral when the wood-colored region is a strip', () => {
    const image = blank(220, 220, background);
    fillRect(image, 30, 20, 120, 110, bright);
    fillRect(image, 10, 150, 210, 190, wood);

    const detected = detectBoardCorners(cv, image);

    expect(detected.confident).toBe(true);
    expectNear(
      detected.corners,
      [
        { x: 30, y: 20 },
        { x: 120, y: 20 },
        { x: 120, y: 110 },
        { x: 30, y: 110 }
      ],
      8
    );
  });

  it('chooses the larger quadrilateral when two bright boards are visible', () => {
    const image = blank(280, 150, background);
    fillRect(image, 12, 16, 132, 136, bright);
    fillRect(image, 160, 36, 230, 106, bright);

    const detected = detectBoardCorners(cv, image);

    expect(detected.confident).toBe(true);
    expectNear(
      detected.corners,
      [
        { x: 12, y: 16 },
        { x: 132, y: 16 },
        { x: 132, y: 136 },
        { x: 12, y: 136 }
      ],
      8
    );
  });

  it('returns an inset outline when the only contour is too small or round', () => {
    const speck = blank(200, 200, background);
    fillRect(speck, 40, 40, 55, 55, wood);
    expect(detectBoardCorners(cv, speck)).toEqual({
      corners: defaultCorners(200, 200),
      confident: false
    });

    const circle = blank(180, 180, background);
    fillDisk(circle, 90, 90, 50, bright);
    expect(detectBoardCorners(cv, circle)).toEqual({
      corners: defaultCorners(180, 180),
      confident: false
    });
  });

  it('finds a board whose edges sit on the photo border', () => {
    const width = 160;
    const height = 140;
    const image = blank(width, height, background);
    fillRect(image, 2, 2, width - 2, height - 2, bright);

    const detected = detectBoardCorners(cv, image);

    expect(detected.confident).toBe(true);
    expectNear(
      detected.corners,
      [
        { x: 2, y: 2 },
        { x: width - 2, y: 2 },
        { x: width - 2, y: height - 2 },
        { x: 2, y: height - 2 }
      ],
      6
    );
  });
});

function blank(width: number, height: number, color: [number, number, number]): ImageData {
  const image = new ImageData(new Uint8ClampedArray(width * height * 4), width, height);
  fillRect(image, 0, 0, width, height, color);
  return image;
}

function fillRect(
  image: ImageData,
  left: number,
  top: number,
  right: number,
  bottom: number,
  color: [number, number, number]
) {
  for (let y = top; y < bottom; y += 1) {
    for (let x = left; x < right; x += 1) {
      const offset = (y * image.width + x) * 4;
      image.data[offset] = color[0];
      image.data[offset + 1] = color[1];
      image.data[offset + 2] = color[2];
      image.data[offset + 3] = 255;
    }
  }
}

function fillDisk(
  image: ImageData,
  centerX: number,
  centerY: number,
  radius: number,
  color: [number, number, number]
) {
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if (Math.hypot(x - centerX, y - centerY) > radius) continue;
      const offset = (y * image.width + x) * 4;
      image.data[offset] = color[0];
      image.data[offset + 1] = color[1];
      image.data[offset + 2] = color[2];
      image.data[offset + 3] = 255;
    }
  }
}

function expectNear(actual: Quadrilateral, expected: Quadrilateral, tolerance: number) {
  expected.forEach((corner, index) => {
    expect(Math.hypot(actual[index].x - corner.x, actual[index].y - corner.y)).toBeLessThan(
      tolerance
    );
  });
}
