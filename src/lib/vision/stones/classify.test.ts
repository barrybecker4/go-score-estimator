import { createBoard } from '#lib/go/board';
import { describe, expect, it } from 'vitest';
import {
  classifyBoard,
  intersectionCenter,
  readBoard,
  recognitionBoard,
  uncertainPoints
} from './classify';
import type { StoneSample } from './lightness';

const emptySample: StoneSample = {
  stone: null,
  confidence: 1,
  features: { lightness: 50, contrast: 0, coolness: 0 }
};

function blank(side: number, color: [number, number, number]): ImageData {
  const data = new Uint8ClampedArray(side * side * 4);
  for (let index = 0; index < side * side; index += 1) {
    data[index * 4] = color[0];
    data[index * 4 + 1] = color[1];
    data[index * 4 + 2] = color[2];
    data[index * 4 + 3] = 255;
  }
  return { width: side, height: side, data, colorSpace: 'srgb' } as ImageData;
}

function paint(image: ImageData, x: number, y: number, color: [number, number, number]) {
  const pixelX = Math.round(x);
  const pixelY = Math.round(y);
  if (pixelX < 0 || pixelY < 0 || pixelX >= image.width || pixelY >= image.height) return;
  const offset = (pixelY * image.width + pixelX) * 4;
  image.data[offset] = color[0];
  image.data[offset + 1] = color[1];
  image.data[offset + 2] = color[2];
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

describe('intersectionCenter', () => {
  it('keeps every intersection inside the image', () => {
    for (const size of [9, 13, 19]) {
      const first = intersectionCenter(size, 0, 0, 100, 50);
      const last = intersectionCenter(size, size - 1, size - 1, 100, 50);

      expect(first.x).toBeGreaterThan(0);
      expect(first.y).toBeGreaterThan(0);
      expect(last.x).toBeLessThan(100);
      expect(last.y).toBeLessThan(50);
    }
    expect(intersectionCenter(9, 0, 8, 90, 45)).toEqual({ x: 5, y: 42.5 });
  });
});

describe('uncertainPoints', () => {
  const confidence = [
    [0.9, 0.72],
    [0.71, 0.2]
  ];

  it('flags points below the cutoff and skips exact matches and manual points', () => {
    expect(uncertainPoints(confidence, new Set())).toEqual([
      { x: 0, y: 1 },
      { x: 1, y: 1 }
    ]);
    expect(uncertainPoints(confidence, new Set(['1,1']))).toEqual([{ x: 0, y: 1 }]);
    expect(uncertainPoints(confidence, new Set(), 0.2)).toEqual([]);
  });
});

describe('recognitionBoard', () => {
  it('rejects samples that do not match the selected size', () => {
    const shortRow = Array.from({ length: 9 }, () => Array.from({ length: 8 }, () => emptySample));
    const extraRow = Array.from({ length: 10 }, () => Array.from({ length: 9 }, () => emptySample));

    expect(() => recognitionBoard(createBoard(9), shortRow, new Set())).toThrow(/selected size/);
    expect(() => recognitionBoard(createBoard(9), extraRow, new Set())).toThrow(/selected size/);
  });

  it('keeps a manual erasure when recognition sees a stone', () => {
    const samples = Array.from({ length: 9 }, () =>
      Array.from({ length: 9 }, () => ({
        ...emptySample,
        stone: 'black' as const,
        confidence: 0.99
      }))
    );

    const recognized = recognitionBoard(createBoard(9), samples, new Set(['0,0']));

    expect(recognized.board.intersections[0][0]).toBeNull();
    expect(recognized.board.intersections[1][1]).toBe('black');
    expect(recognized.uncertain).toEqual([]);
  });
});

describe('readBoard', () => {
  it('uses the fallback size when the photo has no grid', () => {
    const read = readBoard(blank(40, [210, 164, 90]), 13);

    expect(read.size).toBe(13);
    expect(read.samples).toHaveLength(13);
    expect(read.samples.every((row) => row.length === 13)).toBe(true);
    expect(read.samples[0][0].stone).toBeNull();
  });
});

describe('classifyBoard', () => {
  it('samples with the typical spacing when the first gap is an outlier', () => {
    const image = blank(200, [210, 164, 90]);
    // Ring sampling reaches ~0.28 of spacing; a radius-5 disk leaves the outer
    // samples on wood, and ink-aware cleanup then keeps that wood.
    disk(image, 80, 100, 7, [18, 18, 18]);
    const xs = [18, 20, 40, 60, 80, 100, 120, 140, 160];
    const ys = [20, 40, 60, 80, 100, 120, 140, 160, 180];

    const samples = classifyBoard(image, 9, { size: 9, xs, ys });

    expect(samples[4][4].stone).toBe('black');
    expect(samples[0][0].stone).toBeNull();
  });

  it('ignores a located grid whose size is not the size being read', () => {
    const image = blank(90, [210, 164, 90]);
    const center = intersectionCenter(9, 4, 4, 90, 90);
    disk(image, center.x, center.y, 4, [246, 246, 246]);
    const shifted = {
      size: 19 as const,
      xs: Array.from({ length: 19 }, () => 1),
      ys: Array.from({ length: 19 }, () => 1)
    };

    expect(classifyBoard(image, 9, shifted)[4][4].stone).toBe('white');
  });

  it('scores a stone against the shade around it', () => {
    const image = blank(90, [80, 50, 25]);
    for (let y = 0; y < image.height; y += 1) {
      for (let x = 40; x < image.width; x += 1) paint(image, x, y, [220, 180, 110]);
    }
    const center = intersectionCenter(9, 0, 4, 90, 90);
    disk(image, center.x, center.y, 3.5, [210, 210, 210]);

    const samples = classifyBoard(image, 9);

    expect(samples[4][0].features.deltaL).toBeGreaterThan(5);
    expect(samples[4][0].features.wood?.l).toBeLessThan((samples[4][8].features.wood?.l ?? 0) - 10);
  });
});
