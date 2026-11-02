import { describe, expect, it } from 'vitest';
import { mapFromSquare, mapToSquare } from '../geometry/homography';
import { orderCorners, type ImagePoint, type Quadrilateral } from '../geometry/quad';
import { latticeCorners } from './lattice';

const wood: [number, number, number] = [210, 164, 90];
const ink: [number, number, number] = [48, 32, 18];
const black: [number, number, number] = [24, 20, 18];
const white: [number, number, number] = [236, 230, 220];

describe('latticeCorners', () => {
  it('recovers a keystoned board whose background matches the wood', () => {
    const size = 9;
    const side = 400;
    const keystone: Quadrilateral = [
      { x: 70, y: 50 },
      { x: 330, y: 70 },
      { x: 370, y: 350 },
      { x: 40, y: 360 }
    ];
    const image = perspectiveGrid(size, side, keystone);

    const found = latticeCorners(image);
    expect(found).not.toBeNull();
    expect(found).not.toBeNull();
    expectCornersNearSquare(found!, keystone, side);
  });

  it('recovers a keystoned board turned more than twenty degrees', () => {
    const size = 9;
    const side = 420;
    const keystone: Quadrilateral = [
      { x: 120, y: 30 },
      { x: 390, y: 140 },
      { x: 300, y: 390 },
      { x: 30, y: 280 }
    ];
    const image = perspectiveGrid(size, side, keystone);

    const found = latticeCorners(image);
    expect(found).not.toBeNull();
    expectCornersNearSquare(found!, keystone, side);
  });

  it('recovers a keystoned board when stones break some of the lines', () => {
    const size = 9;
    const side = 400;
    const keystone: Quadrilateral = [
      { x: 70, y: 50 },
      { x: 330, y: 70 },
      { x: 370, y: 350 },
      { x: 40, y: 360 }
    ];
    const stones: { x: number; y: number; color: [number, number, number] }[] = [
      { x: 2, y: 2, color: black },
      { x: 4, y: 4, color: white },
      { x: 6, y: 3, color: black },
      { x: 1, y: 6, color: white },
      { x: 6, y: 1, color: black },
      { x: 5, y: 6, color: white },
      { x: 3, y: 5, color: black },
      { x: 7, y: 7, color: white }
    ];
    const image = perspectiveGrid(size, side, keystone, stones);

    const found = latticeCorners(image);
    expect(found).not.toBeNull();
    expectCornersNearSquare(found!, keystone, side);
  });
});

function expectCornersNearSquare(found: Quadrilateral, outline: Quadrilateral, side: number) {
  const errors = cornerErrors(found, outline, side);
  expect(Math.max(...errors)).toBeLessThan(side / 9 / 4);
}

function cornerErrors(found: Quadrilateral, outline: Quadrilateral, side: number): number[] {
  const ordered = orderCorners(found);
  const targets: ImagePoint[] = [
    { x: 0, y: 0 },
    { x: side, y: 0 },
    { x: side, y: side },
    { x: 0, y: side }
  ];
  return ordered.map((corner, index) => {
    const mapped = mapToSquare(outline, side, corner);
    return Math.hypot(mapped.x - targets[index].x, mapped.y - targets[index].y);
  });
}

function perspectiveGrid(
  size: number,
  side: number,
  outline: Quadrilateral,
  stones: { x: number; y: number; color: [number, number, number] }[] = []
): ImageData {
  const image = blank(side, wood);
  const margin = 0.9;
  const spacing = side / (size - 1 + margin * 2);
  const origin = margin * spacing;

  const mapPoint = (x: number, y: number): ImagePoint => mapFromSquare(outline, side, { x, y });

  for (let index = 0; index < size; index += 1) {
    const position = origin + index * spacing;
    strokeMapped(
      image,
      mapPoint(origin, position),
      mapPoint(origin + (size - 1) * spacing, position)
    );
    strokeMapped(
      image,
      mapPoint(position, origin),
      mapPoint(position, origin + (size - 1) * spacing)
    );
  }

  for (const stone of stones) {
    const center = mapPoint(origin + stone.x * spacing, origin + stone.y * spacing);
    const radius = spacing * 0.42;
    disk(image, center.x, center.y, radius, stone.color);
  }
  return image;
}

function strokeMapped(image: ImageData, start: ImagePoint, end: ImagePoint) {
  const steps = Math.max(2, Math.round(Math.hypot(end.x - start.x, end.y - start.y)));
  for (let step = 0; step <= steps; step += 1) {
    const x = start.x + ((end.x - start.x) * step) / steps;
    const y = start.y + ((end.y - start.y) * step) / steps;
    paint(image, Math.round(x), Math.round(y), ink);
    paint(image, Math.round(x) + 1, Math.round(y), ink);
    paint(image, Math.round(x), Math.round(y) + 1, ink);
  }
}

function disk(
  image: ImageData,
  cx: number,
  cy: number,
  radius: number,
  color: [number, number, number]
) {
  const left = Math.max(0, Math.floor(cx - radius));
  const right = Math.min(image.width - 1, Math.ceil(cx + radius));
  const top = Math.max(0, Math.floor(cy - radius));
  const bottom = Math.min(image.height - 1, Math.ceil(cy + radius));
  const radiusSq = radius * radius;
  for (let y = top; y <= bottom; y += 1) {
    for (let x = left; x <= right; x += 1) {
      if ((x - cx) ** 2 + (y - cy) ** 2 <= radiusSq) paint(image, x, y, color);
    }
  }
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

function paint(image: ImageData, x: number, y: number, color: [number, number, number]) {
  if (x < 0 || y < 0 || x >= image.width || y >= image.height) return;
  const offset = (y * image.width + x) * 4;
  image.data[offset] = color[0];
  image.data[offset + 1] = color[1];
  image.data[offset + 2] = color[2];
  image.data[offset + 3] = 255;
}
