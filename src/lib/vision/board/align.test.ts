import type { BoardSize } from '#lib/go/types';
import { describe, expect, it } from 'vitest';
import type { Quadrilateral } from '../geometry/quad';
import { alignPhoto } from './align';

const wood: [number, number, number] = [210, 164, 90];
const line: [number, number, number] = [48, 32, 18];

describe('alignPhoto', () => {
  it('keeps a confident wood quad that fits the grid', () => {
    const size: BoardSize = 19;
    const side = 480;
    const margin = 1;
    const image = drawGrid(size, side, margin);
    const spacing = side / (size - 1 + margin * 2);
    const origin = margin * spacing;
    const board: Quadrilateral = [
      { x: origin - spacing * 0.9, y: origin - spacing * 0.9 },
      { x: origin + (size - 1) * spacing + spacing * 0.9, y: origin - spacing * 0.9 },
      {
        x: origin + (size - 1) * spacing + spacing * 0.9,
        y: origin + (size - 1) * spacing + spacing * 0.9
      },
      { x: origin - spacing * 0.9, y: origin + (size - 1) * spacing + spacing * 0.9 }
    ];

    const result = alignPhoto(image, { corners: board, confident: true });
    expect(result.found).toBe(true);
    expect(result.corners).toEqual(board);
  });

  it('uses the grid when a confident quad is stuck to the photo edge', () => {
    const size: BoardSize = 9;
    const side = 360;
    const margin = 3;
    const image = drawInsetGrid(size, side, margin);
    const spacing = side / (size - 1 + margin * 2);
    const origin = margin * spacing;
    const frame: Quadrilateral = [
      { x: 0, y: 0 },
      { x: side - 1, y: 0 },
      { x: side - 1, y: side - 1 },
      { x: 0, y: side - 1 }
    ];

    const result = alignPhoto(image, { corners: frame, confident: true });

    expect(result.found).toBe(true);
    expect(result.corners[0].y).toBeGreaterThan(origin - spacing);
    expect(result.corners[0].y).toBeLessThan(origin);
  });

  it('reports not found when detection is unconfident and there is no grid', () => {
    const image = blank(120, wood);
    const corners: Quadrilateral = [
      { x: 6, y: 6 },
      { x: 114, y: 6 },
      { x: 114, y: 114 },
      { x: 6, y: 114 }
    ];
    const result = alignPhoto(image, { corners, confident: false });
    expect(result.found).toBe(false);
    expect(result.corners).toEqual(corners);
  });

  it('trusts a confident quad when the photo has no grid', () => {
    const image = blank(120, wood);
    const corners: Quadrilateral = [
      { x: 6, y: 6 },
      { x: 114, y: 6 },
      { x: 114, y: 114 },
      { x: 6, y: 114 }
    ];

    expect(alignPhoto(image, { corners, confident: true })).toEqual({ corners, found: true });
  });

  it('uses the grid when detection is unconfident', () => {
    const size: BoardSize = 9;
    const side = 360;
    const margin = 1;
    const image = drawGrid(size, side, margin);
    const wrong: Quadrilateral = [
      { x: 4, y: 4 },
      { x: 40, y: 4 },
      { x: 40, y: 40 },
      { x: 4, y: 40 }
    ];

    const result = alignPhoto(image, { corners: wrong, confident: false });

    expect(result.found).toBe(true);
    expect(result.corners[1].x).toBeGreaterThan(300);
    expect(result.corners[2].y).toBeGreaterThan(300);
  });

  it('uses the grid when a confident quad cuts across the board', () => {
    const size: BoardSize = 9;
    const side = 360;
    const margin = 1;
    const image = drawGrid(size, side, margin);
    const spacing = side / (size - 1 + margin * 2);
    const origin = margin * spacing;
    const far = origin + (size - 1) * spacing;
    const cut: Quadrilateral = [
      { x: origin - spacing * 0.5, y: origin - spacing * 0.5 },
      { x: far + spacing * 0.5, y: origin - spacing * 0.5 },
      { x: far + spacing * 0.5, y: far + spacing * 0.5 },
      { x: origin - spacing * 0.5, y: origin + spacing * 3 }
    ];

    const result = alignPhoto(image, { corners: cut, confident: true });

    expect(result.corners[3].y).toBeGreaterThan(far);
  });

  it('keeps a confident quad that sits just inside the photo edge', () => {
    const size: BoardSize = 9;
    const side = 360;
    const image = drawInsetGrid(size, side, 3);
    const frame: Quadrilateral = [
      { x: 3, y: 3 },
      { x: side - 4, y: 3 },
      { x: side - 4, y: side - 4 },
      { x: 3, y: side - 4 }
    ];

    expect(alignPhoto(image, { corners: frame, confident: true }).corners).toEqual(frame);
  });
});

function drawInsetGrid(size: BoardSize, side: number, margin: number): ImageData {
  const image = blank(side, wood);
  const spacing = side / (size - 1 + margin * 2);
  const origin = margin * spacing;
  const far = origin + (size - 1) * spacing;
  for (let index = 0; index < size; index += 1) {
    const position = origin + index * spacing;
    stroke(image, origin, position, far, position, line);
    stroke(image, position, origin, position, far, line);
  }
  return image;
}

function drawGrid(size: BoardSize, side: number, margin: number): ImageData {
  const image = blank(side, wood);
  const spacing = side / (size - 1 + margin * 2);
  const origin = margin * spacing;
  for (let index = 0; index < size; index += 1) {
    const position = origin + index * spacing;
    stroke(image, 0, Math.round(position), side - 1, Math.round(position), line);
    stroke(image, Math.round(position), 0, Math.round(position), side - 1, line);
  }
  return image;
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
  x0: number,
  y0: number,
  x1: number,
  y1: number,
  color: [number, number, number]
) {
  const steps = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0));
  for (let step = 0; step <= steps; step += 1) {
    const x = Math.round(x0 + ((x1 - x0) * step) / steps);
    const y = Math.round(y0 + ((y1 - y0) * step) / steps);
    paint(image, x, y, color);
  }
}

function paint(image: ImageData, x: number, y: number, color: [number, number, number]) {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  const offset = (y * image.width + x) * 4;
  image.data[offset] = color[0];
  image.data[offset + 1] = color[1];
  image.data[offset + 2] = color[2];
  image.data[offset + 3] = 255;
}
