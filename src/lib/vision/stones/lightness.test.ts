import { describe, expect, it } from 'vitest';
import {
  judge,
  median,
  readStones,
  rgbLightness,
  sampleIntersection,
  type StoneFeatures
} from './lightness';

describe('rgbLightness', () => {
  it('maps black and white to Lab L extremes', () => {
    expect(rgbLightness(0, 0, 0)).toBe(0);
    expect(rgbLightness(255, 255, 255)).toBe(100);
  });

  it('weights green above red', () => {
    expect(rgbLightness(128, 128, 128)).toBeCloseTo(53.585, 2);
    expect(rgbLightness(0, 255, 0)).toBeGreaterThan(rgbLightness(255, 0, 0));
  });
});

describe('judge', () => {
  it('treats absolute contrast below 10 as empty', () => {
    expect(judge({ lightness: 50, contrast: 9, coolness: 0 }).stone).toBeNull();
    expect(judge({ lightness: 50, contrast: 9, coolness: 0 }).confidence).toBe(0.92);
    expect(judge({ lightness: 50, contrast: -9, coolness: 0 }).stone).toBeNull();
  });

  it('marks black at the contrast boundaries', () => {
    expect(judge({ lightness: 40, contrast: -10, coolness: 0 })).toEqual({
      stone: 'black',
      confidence: 0,
      features: { lightness: 40, contrast: -10, coolness: 0 }
    });
    expect(judge({ lightness: 30, contrast: -20, coolness: 0 }).confidence).toBe(1);
    expect(judge({ lightness: 20, contrast: -30, coolness: 0 }).stone).toBe('black');
    expect(judge({ lightness: 20, contrast: -30, coolness: 0 }).confidence).toBe(1);
  });

  it('marks white for positive contrast', () => {
    expect(judge({ lightness: 70, contrast: 20, coolness: 0 }).stone).toBe('white');
    expect(judge({ lightness: 70, contrast: 20, coolness: 0 }).confidence).toBe(1);
  });

  it('ramps confidence from zero at contrast 10 to one at contrast 20', () => {
    expect(judge({ lightness: 70, contrast: 10, coolness: 0 })).toMatchObject({
      stone: 'white',
      confidence: 0
    });
    expect(judge({ lightness: 40, contrast: 15, coolness: 0 }).confidence).toBeCloseTo(0.5);
    expect(judge({ lightness: 80, contrast: 50, coolness: 0 }).confidence).toBe(1);
    expect(judge({ lightness: 10, contrast: -50, coolness: 0 }).confidence).toBe(1);
  });
});

describe('median', () => {
  it('returns the middle value without reordering the input', () => {
    const values = [4, 1, 3];

    expect(median([])).toBe(0);
    expect(median([4])).toBe(4);
    expect(median(values)).toBe(3);
    expect(values).toEqual([4, 1, 3]);
    expect(median([1, 2, 3, 10])).toBe(2.5);
  });
});

function feature(lightness: number, contrast: number, coolness: number): StoneFeatures {
  return { lightness, contrast, coolness };
}

describe('readStones', () => {
  const paper = feature(72, 0, -70);

  it('returns an empty list for no intersections', () => {
    expect(readStones([])).toEqual([]);
  });

  it('promotes a pale stone on red paper and leaves a strong white alone', () => {
    const pale = feature(65, 2, -39);
    const strong = feature(90, 25, -5);
    const samples = readStones([...Array.from({ length: 8 }, () => paper), pale, strong]);

    expect(samples[8]).toMatchObject({ stone: 'white', confidence: 2 / 3 });
    expect(samples[9]).toMatchObject({ stone: 'white', confidence: 1 });
    expect(samples[0].stone).toBeNull();
  });

  it('does not relabel stones when the empty points are not red paper', () => {
    const pale = feature(65, 2, -39);
    const samples = readStones([
      ...Array.from({ length: 8 }, () => feature(72, 0, -20)),
      pale,
      pale
    ]);

    expect(samples[8].stone).toBeNull();
    expect(samples[9].stone).toBeNull();
  });

  it('does not relabel stones when too few points show the paper', () => {
    const pale = feature(65, 2, -39);
    const black = feature(18, -40, 0);
    const samples = readStones([
      paper,
      paper,
      paper,
      pale,
      ...Array.from({ length: 6 }, () => black)
    ]);

    expect(samples[3].stone).toBeNull();
    expect(samples[4].stone).toBe('black');
  });

  it('clears a faint white that is as red as the paper', () => {
    const glare = feature(85, 12, -50);
    const real = feature(88, 25, -5);
    const samples = readStones([...Array.from({ length: 8 }, () => paper), glare, real]);

    expect(samples[8].stone).toBeNull();
    expect(samples[9].stone).toBe('white');
  });

  it('clears a weak black that matches the paper and keeps a dark stone', () => {
    const weak = feature(60, -12, -68);
    const dark = feature(18, -40, 0);
    const samples = readStones([...Array.from({ length: 8 }, () => paper), weak, dark]);

    expect(samples[8]).toMatchObject({ stone: null, confidence: 0.55 });
    expect(samples[9].stone).toBe('black');
    expect(samples[9].confidence).toBe(1);
  });
});

function fill(width: number, height: number, color: [number, number, number]): ImageData {
  const data = new Uint8ClampedArray(width * height * 4);
  for (let index = 0; index < width * height; index += 1) {
    data[index * 4] = color[0];
    data[index * 4 + 1] = color[1];
    data[index * 4 + 2] = color[2];
    data[index * 4 + 3] = 255;
  }
  return { width, height, data, colorSpace: 'srgb' } as ImageData;
}

function paint(image: ImageData, x: number, y: number, color: [number, number, number]) {
  const offset = (y * image.width + x) * 4;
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

describe('sampleIntersection', () => {
  it('reports positive contrast for white, negative for black, and none for bare wood', () => {
    const wood: [number, number, number] = [180, 140, 80];
    const image = fill(60, 60, wood);
    const spacing = 40;

    expect(Math.abs(sampleIntersection(image, { x: 30, y: 30 }, spacing).contrast)).toBeLessThan(1);

    disk(image, 30, 30, 12, [250, 250, 250]);
    expect(sampleIntersection(image, { x: 30, y: 30 }, spacing).contrast).toBeGreaterThan(15);

    disk(image, 30, 30, 12, [10, 10, 10]);
    expect(sampleIntersection(image, { x: 30, y: 30 }, spacing).contrast).toBeLessThan(-15);
  });

  it('reads coolness from the stone itself', () => {
    const image = fill(50, 50, [180, 140, 80]);
    disk(image, 25, 25, 12, [200, 20, 20]);
    expect(sampleIntersection(image, { x: 25, y: 25 }, 40).coolness).toBeLessThan(-50);

    disk(image, 25, 25, 12, [20, 20, 200]);
    expect(sampleIntersection(image, { x: 25, y: 25 }, 40).coolness).toBeGreaterThan(50);
  });

  it('stays finite when the intersection is on the image edge', () => {
    const image = fill(15, 15, [180, 140, 80]);
    const features = sampleIntersection(image, { x: 0, y: 0 }, 10);

    expect(Number.isFinite(features.lightness)).toBe(true);
    expect(Number.isFinite(features.contrast)).toBe(true);
    expect(Number.isFinite(features.coolness)).toBe(true);
  });
});
