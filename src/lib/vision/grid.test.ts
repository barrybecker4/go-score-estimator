import type { BoardSize, Stone } from '#lib/go/types';
import { describe, expect, it } from 'vitest';
import { classifyBoard } from './stones/classify';
import type { Quadrilateral } from './geometry/quad';
import { locateGrid } from './grid/locate';
import { cornersForBoard } from './grid/outline';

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

  it('ignores lines on the table outside the wooden board', () => {
    const size: BoardSize = 19;
    const side = 480;
    const margin = 1;
    const image = drawGrid(size, side, margin, emptyStones(size));
    const spacing = side / (size - 1 + margin * 2);
    const origin = margin * spacing;
    for (const y of [472, 476]) stroke(image, 0, y, side - 1, y, [12, 12, 12]);

    const region = {
      left: origin - spacing * 0.5,
      top: origin - spacing * 0.5,
      right: origin + (size - 1) * spacing + spacing * 0.5,
      bottom: origin + (size - 1) * spacing + spacing * 0.5
    };
    const grid = locateGrid(image, region);

    expect(grid?.size).toBe(size);
    expect(grid?.ys[0]).toBeGreaterThan(region.top);
    expect(grid!.ys.at(-1)!).toBeLessThan(region.bottom);
    grid?.ys.forEach((position, index) => {
      expect(Math.abs(position - (origin + index * spacing))).toBeLessThan(2);
    });
  });

  it('keeps the wooden corners when the detected lines have slid downward', () => {
    const board: Quadrilateral = [
      { x: 20, y: 120 },
      { x: 340, y: 116 },
      { x: 346, y: 448 },
      { x: 26, y: 454 }
    ];
    const spacing = 17;
    const grid = {
      size: 19 as const,
      xs: Array.from({ length: 19 }, (_, index) => 40 + index * spacing),
      ys: Array.from({ length: 19 }, (_, index) => 154 + index * spacing)
    };

    expect(cornersForBoard(grid, board)).toBe(board);
  });

  it('keeps the wooden corners when the lines are only an interior patch', () => {
    const board: Quadrilateral = [
      { x: 64, y: 254 },
      { x: 648, y: 234 },
      { x: 669, y: 883 },
      { x: 64, y: 887 }
    ];
    const spacing = 31;
    const grid = {
      size: 13 as const,
      xs: Array.from({ length: 13 }, (_, index) => 202 + index * spacing),
      ys: Array.from({ length: 13 }, (_, index) => 356 + index * spacing)
    };

    expect(cornersForBoard(grid, board)).toBe(board);
  });

  it('does not stretch the outline to a wood rectangle that contains the table', () => {
    const spacing = 10;
    const grid = {
      size: 19 as const,
      xs: Array.from({ length: 19 }, (_, index) => 40 + index * spacing),
      ys: Array.from({ length: 19 }, (_, index) => 40 + index * spacing)
    };
    const table: Quadrilateral = [
      { x: 0, y: 0 },
      { x: 400, y: 0 },
      { x: 400, y: 400 },
      { x: 0, y: 400 }
    ];

    const corners = cornersForBoard(grid, table);
    expect(corners?.[0].y).toBeGreaterThan(20);
    expect(corners?.[2].y).toBeLessThan(250);
  });

  it('keeps a 9 board when a border makes a 13-line comb fill the frame', () => {
    const size: BoardSize = 9;
    const side = 480;
    const margin = 3;
    const stones = emptyStones(size);
    stones[2][2] = 'black';
    stones[2][6] = 'black';
    for (let x = 0; x < size; x += 1) {
      stones[3][x] = 'black';
      stones[4][x] = 'white';
    }
    stones[6][2] = 'white';
    stones[6][6] = 'white';
    const image = drawGrid(size, side, margin, stones);
    const spacing = side / (size - 1 + margin * 2);
    const origin = (side - 12 * spacing) / 2;
    for (const index of [0, 1, 11, 12]) {
      const position = origin + index * spacing;
      stroke(image, position, 0, position, side - 1, line);
      stroke(image, 0, position, side - 1, position, line);
    }

    expect(locateGrid(image)?.size).toBe(9);
  });

  it('keeps a 19 board when stones hide the bottom lines', () => {
    const size: BoardSize = 19;
    const side = 480;
    const margin = 0.5;
    const image = drawGrid(size, side, margin, emptyStones(size));
    const spacing = side / (size - 1 + margin * 2);
    const origin = margin * spacing;
    const coverFrom = origin + 14 * spacing;
    for (let y = Math.floor(coverFrom); y < side; y += 1) {
      for (let x = 0; x < side; x += 1) paint(image, x, y, wood);
    }

    const grid = locateGrid(image);

    expect(grid?.size).toBe(19);
    grid?.ys.forEach((position, index) => {
      expect(Math.abs(position - (origin + index * spacing))).toBeLessThan(2);
    });
  });

  it('keeps the top line when a border sits one spacing below the grid', () => {
    const size: BoardSize = 9;
    const side = 480;
    const spacing = 36;
    const origin = 50;
    const stones = emptyStones(size);
    for (let y = 0; y < size; y += 1) {
      stones[y][4] = 'black';
      stones[y][5] = 'white';
    }
    const image = blank(side, wood);
    const far = origin + (size - 1) * spacing;
    for (let index = 0; index < size; index += 1) {
      const position = origin + index * spacing;
      if (index !== 0) stroke(image, origin, position, far, position, line);
      stroke(image, position, origin, position, far, line);
    }
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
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
    const border = origin + size * spacing;
    const dark: [number, number, number] = [120, 90, 50];
    // The sheet darkens across the outer spacing, so the true line and the
    // false border are both material edges. A board on a dark table is only
    // an edge at its real outer line.
    for (let y = Math.round(far); y < side; y += 1) {
      const blend = Math.min(1, (y - far) / spacing);
      const color: [number, number, number] = [
        Math.round(wood[0] * (1 - blend) + dark[0] * blend),
        Math.round(wood[1] * (1 - blend) + dark[1] * blend),
        Math.round(wood[2] * (1 - blend) + dark[2] * blend)
      ];
      for (let x = 0; x < side; x += 1) paint(image, x, y, color);
    }
    stroke(image, 0, border, side - 1, border, line);

    const grid = locateGrid(image);

    expect(Math.abs((grid?.ys[0] ?? 0) - origin)).toBeLessThan(spacing * 0.4);
  });

  it('returns no grid when the image has no lines', () => {
    const image = blank(120, wood);
    expect(locateGrid(image)).toBeNull();
  });

  it('snaps a sparse board when stones sit one spacing below the ridge phase', () => {
    const size: BoardSize = 9;
    const side = 360;
    const margin = 0.5;
    const spacing = side / (size - 1 + margin * 2);
    const origin = margin * spacing;
    const stones = emptyStones(size);
    stones[2][2] = 'black';
    stones[2][4] = 'white';
    stones[4][3] = 'black';
    stones[6][6] = 'white';
    const image = drawGrid(size, side, margin, stones);
    stroke(image, origin, origin - spacing, origin + (size - 1) * spacing, origin - spacing, line);

    const grid = locateGrid(image);

    expect(grid?.size).toBe(size);
    expect(Math.abs((grid?.ys[0] ?? 0) - origin)).toBeLessThan(spacing * 0.35);
  });

  it('snaps a crowded board off a half-cell ridge onto the stone centers', () => {
    const size: BoardSize = 9;
    const side = 360;
    const margin = 0.65;
    const spacing = side / (size - 1 + margin * 2);
    const origin = margin * spacing;
    const stones = emptyStones(size);
    for (let y = 0; y < size; y += 1) {
      for (let x = 0; x < size; x += 1) {
        if ((x + y) % 3 === 0) stones[y][x] = 'black';
        else if ((x + y) % 3 === 1) stones[y][x] = 'white';
      }
    }
    const image = drawGrid(size, side, margin, stones);
    // Brighter false lines a half spacing away can win the ridge fit.
    const falseOrigin = origin + spacing * 0.5;
    for (let index = 0; index < size; index += 1) {
      const position = falseOrigin + index * spacing;
      stroke(
        image,
        position - 1,
        falseOrigin,
        position - 1,
        falseOrigin + (size - 1) * spacing,
        line
      );
      stroke(image, position, falseOrigin, position, falseOrigin + (size - 1) * spacing, line);
      stroke(
        image,
        position + 1,
        falseOrigin,
        position + 1,
        falseOrigin + (size - 1) * spacing,
        line
      );
      stroke(
        image,
        falseOrigin,
        position - 1,
        falseOrigin + (size - 1) * spacing,
        position - 1,
        line
      );
      stroke(image, falseOrigin, position, falseOrigin + (size - 1) * spacing, position, line);
      stroke(
        image,
        falseOrigin,
        position + 1,
        falseOrigin + (size - 1) * spacing,
        position + 1,
        line
      );
    }

    const grid = locateGrid(image);

    expect(grid?.size).toBe(size);
    expect(Math.abs((grid?.xs[0] ?? 0) - origin)).toBeLessThan(spacing * 0.35);
    expect(Math.abs((grid?.ys[0] ?? 0) - origin)).toBeLessThan(spacing * 0.35);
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
