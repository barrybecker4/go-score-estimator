import { describe, expect, it } from 'vitest';
import { median, rgbLightness, rgbToLab, sampleIntersection } from './lightness';

describe('rgbToLab', () => {
  it('maps black and white to the Lab extremes', () => {
    expect(rgbToLab(0, 0, 0)).toEqual({ l: 0, a: 0, b: 0 });
    expect(rgbToLab(255, 255, 255).l).toBeCloseTo(100, 0);
    expect(rgbToLab(255, 255, 255).a).toBeCloseTo(0, 0);
    expect(rgbToLab(255, 255, 255).b).toBeCloseTo(0, 0);
  });

  it('puts red toward positive a and yellow wood toward positive b', () => {
    expect(rgbToLab(255, 0, 0).a).toBeGreaterThan(40);
    expect(rgbToLab(200, 160, 80).b).toBeGreaterThan(20);
  });
});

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
    expect(Number.isFinite(features.lab?.l ?? Number.NaN)).toBe(true);
  });

  it('reads color from the ring and not the center', () => {
    const image = fill(80, 80, [180, 140, 80]);
    const spacing = 40;
    const center = { x: 40, y: 40 };
    paintRing(image, center, spacing * 0.16, spacing * 0.32, [200, 20, 20]);
    disk(image, center.x, center.y, spacing * 0.15, [20, 20, 200]);

    expect(sampleIntersection(image, center, spacing).coolness).toBeLessThan(-50);
  });

  it('drops saturated highlight pixels before the ring median', () => {
    const image = fill(80, 80, [180, 140, 80]);
    const spacing = 40;
    const center = { x: 40, y: 40 };
    paintRing(image, center, 0, spacing * 0.32, (x) =>
      x < center.x ? [140, 140, 140] : [255, 255, 255]
    );

    const features = sampleIntersection(image, center, spacing);

    expect(features.lightness).toBeLessThan(70);
    expect(features.lightness).toBeGreaterThan(40);
  });

  it('requires the ring to be dark in every quadrant', () => {
    const image = fill(80, 80, [180, 140, 80]);
    const spacing = 40;
    const center = { x: 40, y: 40 };
    paintRing(image, center, spacing * 0.16, spacing * 0.3, (x, y) =>
      x > center.x && y > center.y ? [180, 140, 80] : [12, 12, 12]
    );

    const partial = sampleIntersection(image, center, spacing);
    expect(partial.contrast).toBeLessThan(-10);
    expect(partial.uniform).toBe(false);

    paintRing(image, center, spacing * 0.16, spacing * 0.3, [12, 12, 12]);
    expect(sampleIntersection(image, center, spacing).uniform).toBe(true);
  });

  it('ignores printed number ink on a white stone when ink-aware', () => {
    const image = fill(80, 80, [180, 140, 80]);
    const spacing = 40;
    const center = { x: 40, y: 40 };
    paintRing(image, center, spacing * 0.16, spacing * 0.3, [235, 235, 235]);
    // Dark ink fills the inner half of one quadrant.
    paintRing(image, center, spacing * 0.16, spacing * 0.22, (x, y) =>
      x >= center.x && y < center.y ? [20, 20, 20] : [235, 235, 235]
    );

    const features = sampleIntersection(image, center, spacing, { inkAware: true });

    expect(features.contrast).toBeGreaterThan(20);
  });

  it('samples the ring on a small grid without using the center', () => {
    const image = fill(40, 40, [180, 140, 80]);
    const spacing = 10;
    const center = { x: 20, y: 20 };
    paintRing(image, center, spacing * 0.16, spacing * 0.32, [200, 20, 20]);
    disk(image, center.x, center.y, spacing * 0.15, [20, 20, 200]);

    expect(sampleIntersection(image, center, spacing).coolness).toBeLessThan(-20);
  });
});

function paintRing(
  image: ImageData,
  center: { x: number; y: number },
  inner: number,
  outer: number,
  colorAt: [number, number, number] | ((x: number, y: number) => [number, number, number])
) {
  const color = typeof colorAt === 'function' ? colorAt : () => colorAt;
  const minX = Math.max(0, Math.floor(center.x - outer));
  const maxX = Math.min(image.width - 1, Math.ceil(center.x + outer));
  const minY = Math.max(0, Math.floor(center.y - outer));
  const maxY = Math.min(image.height - 1, Math.ceil(center.y + outer));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const distance = Math.hypot(x - center.x, y - center.y);
      if (distance < inner || distance > outer) continue;
      paint(image, x, y, color(x, y));
    }
  }
}
