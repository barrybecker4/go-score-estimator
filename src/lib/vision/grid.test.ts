import type { BoardSize, Stone } from '#lib/go/types';
import { describe, expect, it } from 'vitest';
import { classifyBoard } from './classify';
import { locateGrid } from './grid';

const wood: [number, number, number] = [210, 164, 90];
const line: [number, number, number] = [48, 32, 18];

describe('board grid', () => {
  it.each([
    [9, 0.5, 360],
    [13, 0.5, 360],
    [19, 0.5, 480],
    [19, 0.8, 480],
    [19, 0.2, 480],
    [9, 1.2, 360],
    [19, 4, 480],
    [13, 4, 480],
    [9, 4, 360]
  ] as const)('finds a %i board with margin %s', (size, margin, side) => {
    const image = drawGrid(size, side, margin, []);
    const grid = locateGrid(image);
    const spacing = side / (size - 1 + margin * 2);
    const origin = margin * spacing;

    expect(grid?.size).toBe(size);
    grid?.xs.forEach((position, index) => {
      expect(Math.abs(position - (origin + index * spacing))).toBeLessThan(2);
    });
    grid?.ys.forEach((position, index) => {
      expect(Math.abs(position - (origin + index * spacing))).toBeLessThan(2);
    });
  });

  it('reads stones at the detected intersections when the margin is not half a cell', () => {
    const size: BoardSize = 19;
    const stones = emptyStones(size);
    stones[0][0] = 'black';
    stones[2][4] = 'white';
    const image = drawGrid(size, 480, 0.8, stones);
    const grid = locateGrid(image);
    expect(grid).not.toBeNull();

    const samples = classifyBoard(image, grid!.size, grid!);

    expect(samples[0][0].stone).toBe('black');
    expect(samples[2][4].stone).toBe('white');
    expect(samples[8][8].stone).toBeNull();
  });

  it('returns no grid when the image has no lines', () => {
    const image = blank(120, wood);
    expect(locateGrid(image)).toBeNull();
  });
});

function drawGrid(size: BoardSize, side: number, margin: number, stones: Stone[][]): ImageData {
  const image = blank(side, wood);
  const spacing = side / (size - 1 + margin * 2);
  const origin = margin * spacing;
  for (let index = 0; index < size; index += 1) {
    const position = origin + index * spacing;
    stroke(image, position, origin, position, origin + (size - 1) * spacing, line);
    stroke(image, origin, position, origin + (size - 1) * spacing, position, line);
  }
  for (let y = 0; y < stones.length; y += 1) {
    for (let x = 0; x < stones[y].length; x += 1) {
      const stone = stones[y][x];
      if (!stone) continue;
      disk(
        image,
        origin + x * spacing,
        origin + y * spacing,
        spacing * 0.42,
        stone === 'white' ? [246, 246, 246] : [18, 18, 18]
      );
    }
  }
  return image;
}

function emptyStones(size: number): Stone[][] {
  return Array.from({ length: size }, () => Array<Stone>(size).fill(null));
}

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
