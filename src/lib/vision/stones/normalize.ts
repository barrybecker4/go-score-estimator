import { median, type LabColor } from './lightness';

// A neighboring stone's shadow is well below the wood. Ordinary lighting is not.
const darkPocketGap = 15;

export type IntersectionReading = {
  annulus: LabColor;
  pockets: LabColor[];
};

export type NormalizedIntersection = {
  deltaL: number;
  deltaChroma: number;
  wood: LabColor;
};

export function normalizeIntersections(
  grid: readonly (readonly IntersectionReading[])[]
): NormalizedIntersection[][] {
  return grid.map((row, y) =>
    row.map((reading, x) => {
      const wood = localWood(grid, x, y);
      return {
        deltaL: reading.annulus.l - wood.l,
        deltaChroma: Math.hypot(reading.annulus.a - wood.a, reading.annulus.b - wood.b),
        wood
      };
    })
  );
}

// Rank of deltaL across the board. Clustering uses this only to place seeds.
export function deltaLPercentile(values: readonly number[], fraction: number): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((left, right) => left - right);
  const index = Math.min(1, Math.max(0, fraction)) * (sorted.length - 1);
  const lower = Math.floor(index);
  const upper = Math.ceil(index);
  if (lower === upper) return sorted[lower];
  const weight = index - lower;
  return sorted[lower] * (1 - weight) + sorted[upper] * weight;
}

function localWood(
  grid: readonly (readonly IntersectionReading[])[],
  x: number,
  y: number
): LabColor {
  const pockets: LabColor[] = [];
  for (let dy = -1; dy <= 1; dy += 1) {
    for (let dx = -1; dx <= 1; dx += 1) {
      const cell = grid[y + dy]?.[x + dx];
      if (cell) pockets.push(...cell.pockets);
    }
  }
  if (pockets.length === 0) return grid[y][x].annulus;
  const level = median(pockets.map((pocket) => pocket.l));
  const kept = pockets.filter((pocket) => pocket.l >= level - darkPocketGap);
  const used = kept.length > 0 ? kept : pockets;
  return {
    l: median(used.map((pocket) => pocket.l)),
    a: median(used.map((pocket) => pocket.a)),
    b: median(used.map((pocket) => pocket.b))
  };
}
