import { describe, expect, it } from 'vitest';
import { locateGrid } from './locate';

const wood: [number, number, number] = [210, 164, 90];
const line: [number, number, number] = [48, 32, 18];

function blank(width: number, height: number, color: [number, number, number]): ImageData {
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
  const pixelX = Math.round(x);
  const pixelY = Math.round(y);
  if (pixelX < 0 || pixelY < 0 || pixelX >= image.width || pixelY >= image.height) return;
  const offset = (pixelY * image.width + pixelX) * 4;
  image.data[offset] = color[0];
  image.data[offset + 1] = color[1];
  image.data[offset + 2] = color[2];
}

function stroke(
  image: ImageData,
  x1: number,
  y1: number,
  x2: number,
  y2: number,
  color: [number, number, number]
) {
  const steps = Math.max(1, Math.round(Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1))));
  for (let step = 0; step <= steps; step += 1) {
    paint(image, x1 + ((x2 - x1) * step) / steps, y1 + ((y2 - y1) * step) / steps, color);
  }
}

describe('locateGrid', () => {
  it('returns no grid for a tiny image or for lines that run in only one direction', () => {
    expect(locateGrid(blank(6, 6, wood))).toBeNull();

    const rows = blank(90, 90, wood);
    for (let index = 0; index < 6; index += 1) {
      const y = 15 + index * 12;
      stroke(rows, 10, y, 80, y, line);
    }
    expect(locateGrid(rows)).toBeNull();
  });

  it('finds a square lattice on a rectangular photo', () => {
    const width = 160;
    const height = 120;
    const spacing = 12;
    const originX = 32;
    const originY = 12;
    const image = blank(width, height, wood);
    const far = originX + 8 * spacing;

    for (let index = 0; index < 9; index += 1) {
      const x = originX + index * spacing;
      const y = originY + index * spacing;
      stroke(image, x, originY, x, originY + 8 * spacing, line);
      stroke(image, originX, y, far, y, line);
    }

    const grid = locateGrid(image);

    expect(grid?.size).toBe(9);
    grid?.xs.forEach((position, index) => {
      expect(Math.abs(position - (originX + index * spacing))).toBeLessThan(2);
    });
    grid?.ys.forEach((position, index) => {
      expect(Math.abs(position - (originY + index * spacing))).toBeLessThan(2);
    });
  });

  it('returns no grid when the search region excludes the lines', () => {
    const image = blank(100, 100, wood);
    for (let index = 0; index < 9; index += 1) {
      const position = 20 + index * 8;
      stroke(image, position, 20, position, 84, line);
      stroke(image, 20, position, 84, position, line);
    }

    expect(locateGrid(image, { left: 0, top: 0, right: 12, bottom: 12 })).toBeNull();
  });

  it('keeps a required board size instead of guessing another', () => {
    const spacing = 10;
    const origin = 15;
    const image = blank(120, 120, wood);
    for (let index = 0; index < 9; index += 1) {
      const position = origin + index * spacing;
      stroke(image, position, origin, position, origin + 8 * spacing, line);
      stroke(image, origin, position, origin + 8 * spacing, position, line);
    }

    expect(locateGrid(image)?.size).toBe(9);
    expect(locateGrid(image, undefined, { size: 9 })?.size).toBe(9);
    expect(locateGrid(image, undefined, { size: 13 })?.size).toBe(13);
  });
});
