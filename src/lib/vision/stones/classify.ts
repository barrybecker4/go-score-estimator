import { createBoard } from '#lib/go/board';
import type { Board, BoardSize, Point } from '#lib/go/types';
import { locateGrid, type LocatedGrid } from '../grid/locate';
import { clusterStones } from './cluster';
import { normalizeIntersections } from './normalize';
import { median, sampleIntersection, type StoneFeatures, type StoneSample } from './lightness';

export const lowConfidenceThreshold = 0.72;

export type { StoneFeatures, StoneSample };

export type CropCenter = { x: number; y: number };

export type IntersectionLayout = {
  spacing: number;
  centers: CropCenter[][];
};

export function intersectionCenter(
  size: number,
  x: number,
  y: number,
  width: number,
  height: number
): { x: number; y: number } {
  return { x: ((x + 0.5) * width) / size, y: ((y + 0.5) * height) / size };
}

export function boardLayout(
  image: ImageData,
  size: BoardSize,
  grid?: LocatedGrid
): IntersectionLayout {
  const aligned = grid?.size === size ? grid : undefined;
  const spacing = aligned
    ? Math.min(gap(aligned.xs), gap(aligned.ys))
    : Math.min(image.width, image.height) / size;
  const columns = aligned ? fannedColumns(image, aligned) : undefined;
  const rows = aligned && columns ? alignedRows(image, aligned, columns) : undefined;
  const centers: CropCenter[][] = [];
  for (let y = 0; y < size; y += 1) {
    const row: CropCenter[] = [];
    for (let x = 0; x < size; x += 1) {
      row.push(
        aligned
          ? { x: columns![y][x], y: rows![y] }
          : intersectionCenter(size, x, y, image.width, image.height)
      );
    }
    centers.push(row);
  }
  return { spacing, centers };
}

export function classifyBoard(
  image: ImageData,
  size: BoardSize,
  grid?: LocatedGrid
): StoneSample[][] {
  const aligned = grid?.size === size ? grid : undefined;
  const spacing = aligned
    ? Math.min(gap(aligned.xs), gap(aligned.ys))
    : Math.min(image.width, image.height) / size;
  const columns = aligned ? fannedColumns(image, aligned) : undefined;
  const rows = aligned && columns ? alignedRows(image, aligned, columns) : undefined;
  const features: StoneFeatures[] = [];

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const center = aligned
        ? { x: columns![y][x], y: rows![y] }
        : intersectionCenter(size, x, y, image.width, image.height);
      features.push(sampleIntersection(image, center, spacing, { inkAware: true }));
    }
  }

  applyLocalWood(features, size);
  const labeled = clusterStones(
    features.map((feature) => ({
      deltaL: feature.deltaL ?? feature.contrast,
      deltaChroma: feature.deltaChroma ?? 0
    }))
  );
  const samples: StoneSample[][] = [];
  for (let y = 0; y < size; y += 1) {
    const row: StoneSample[] = [];
    for (let x = 0; x < size; x += 1) {
      const index = y * size + x;
      const label = labeled[index];
      row.push({
        ...label,
        stone: label.stone === 'white' && onOwnPaper(features[index]) ? null : label.stone,
        features: features[index]
      });
    }
    samples.push(row);
  }
  return samples;
}

// The bright end of a lighting ramp is only a few L* above the paper in its own
// squares, and about the same color. A white stone is lighter than those squares
// or clearly a different color. Spread-out pockets have landed on the stone, so
// they are not a paper reading.
const ownPaperLightness = 5;
const ownPaperChroma = 5;
const ownPaperSpread = 9;

function onOwnPaper(feature: StoneFeatures): boolean {
  const pockets = feature.pockets ?? [];
  if (!feature.lab || pockets.length < 3) return false;
  const levels = pockets.map((pocket) => pocket.l);
  if (Math.max(...levels) - Math.min(...levels) > ownPaperSpread) return false;
  const wood = {
    l: median(levels),
    a: median(pockets.map((pocket) => pocket.a)),
    b: median(pockets.map((pocket) => pocket.b))
  };
  return (
    feature.lab.l - wood.l < ownPaperLightness &&
    Math.hypot(feature.lab.a - wood.a, feature.lab.b - wood.b) < ownPaperChroma
  );
}

function applyLocalWood(features: StoneFeatures[], size: number): void {
  const grid = [];
  for (let y = 0; y < size; y += 1) {
    const row = [];
    for (let x = 0; x < size; x += 1) {
      const feature = features[y * size + x];
      row.push({
        annulus: feature.lab ?? { l: feature.lightness, a: 0, b: 0 },
        pockets: feature.pockets ?? []
      });
    }
    grid.push(row);
  }
  const normalized = normalizeIntersections(grid);
  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const feature = features[y * size + x];
      const local = normalized[y][x];
      feature.wood = local.wood;
      feature.contrast = local.deltaL;
      feature.deltaL = local.deltaL;
      feature.deltaChroma = local.deltaChroma;
    }
  }
}

export function readBoard(
  image: ImageData,
  fallbackSize: BoardSize
): { size: BoardSize; samples: StoneSample[][] } {
  const grid = locateGrid(image);
  const size = grid?.size ?? fallbackSize;
  return {
    size,
    samples: classifyBoard(image, size, grid?.size === size ? grid : undefined)
  };
}

export function uncertainPoints(
  confidence: readonly (readonly number[])[],
  manual: ReadonlySet<string>,
  threshold = lowConfidenceThreshold
): Point[] {
  const uncertain: Point[] = [];
  for (let y = 0; y < confidence.length; y += 1) {
    for (let x = 0; x < confidence[y].length; x += 1) {
      const key = `${x},${y}`;
      if (!manual.has(key) && confidence[y][x] < threshold) uncertain.push({ x, y });
    }
  }
  return uncertain;
}

export function recognitionBoard(
  current: Board,
  samples: StoneSample[][],
  manual: ReadonlySet<string>,
  threshold = lowConfidenceThreshold
): { board: Board; uncertain: Point[] } {
  if (samples.length !== current.size || samples.some((row) => row.length !== current.size)) {
    throw new Error('The recognized board does not match the selected size.');
  }

  const board = createBoard(current.size);
  for (let y = 0; y < current.size; y += 1) {
    for (let x = 0; x < current.size; x += 1) {
      const key = `${x},${y}`;
      const sample = samples[y][x];
      board.intersections[y][x] = manual.has(key) ? current.intersections[y][x] : sample.stone;
    }
  }
  return {
    board,
    uncertain: uncertainPoints(
      samples.map((row) => row.map((sample) => sample.confidence)),
      manual,
      threshold
    )
  };
}

function gap(positions: number[]): number {
  if (positions.length < 2) return 1;
  const gaps: number[] = [];
  for (let index = 1; index < positions.length; index += 1) {
    gaps.push(Math.abs(positions[index] - positions[index - 1]));
  }
  // One bad interval, often the first, must not shrink the stone sample to a point.
  return median(gaps);
}

type LineAnchor = { y: number; column: number; x: number };
type ColumnFit = { slope: number; intercept: number };

// A keystoned warp keeps one spacing at the top and a wider one at the bottom,
// so a single set of columns misses the outer stones. Follow the vertical
// lines where they are visible and leave a rectangular grid untouched.
function fannedColumns(image: ImageData, grid: LocatedGrid): number[][] {
  const spacing = gap(grid.xs);
  const anchors = columnAnchors(image, grid, spacing);
  const fits = grid.xs.map((_, column) => fitColumn(anchors, column));
  const height = grid.ys[grid.ys.length - 1] - grid.ys[0];
  const fans = fits.some((fit) => fit !== null && Math.abs(fit.slope) * height > spacing * 0.2);
  if (!fans) return grid.ys.map(() => grid.xs);
  return grid.ys.map((y) =>
    grid.xs.map((fallback, column) => {
      const fit = fits[column];
      if (!fit) return fallback;
      const x = fit.intercept + fit.slope * y;
      if (x < spacing * 0.2 || x > image.width - 1 - spacing * 0.2) return fallback;
      return x;
    })
  );
}

function columnAnchors(image: ImageData, grid: LocatedGrid, spacing: number): LineAnchor[] {
  const anchors: LineAnchor[] = [];
  const step = Math.max(12, Math.round(spacing * 0.12));
  const first = Math.max(0, Math.round(grid.ys[0]));
  const last = Math.min(image.height - 1, Math.round(grid.ys[grid.ys.length - 1]));
  for (let y = first; y <= last; y += step) {
    const found = verticalLinesAt(image, y, spacing);
    if (!evenlySpaced(found, spacing)) continue;
    anchors.push(...alignedLines(found, grid.xs, spacing, y));
  }
  return anchors;
}

function verticalLinesAt(image: ImageData, y: number, spacing: number): number[] {
  const reach = Math.max(4, Math.round(spacing * 0.28));
  const found: number[] = [];
  for (let x = reach; x < image.width - reach; x += 1) {
    const center = lumaAt(image, x, y);
    const sides = Math.min(lumaAt(image, x - reach, y), lumaAt(image, x + reach, y));
    if (sides - center < 18) continue;
    if (center > lumaAt(image, x - 2, y) || center > lumaAt(image, x + 2, y)) continue;
    if (found.length > 0 && x - found[found.length - 1] < spacing * 0.45) {
      if (center < lumaAt(image, found[found.length - 1], y)) found[found.length - 1] = x;
      continue;
    }
    found.push(x);
  }
  return found;
}

function evenlySpaced(found: number[], spacing: number): boolean {
  if (found.length < 3) return false;
  const gaps = found.slice(1).map((position, index) => position - found[index]);
  const mean = gaps.reduce((total, gapSize) => total + gapSize, 0) / gaps.length;
  if (mean < spacing * 0.75 || mean > spacing * 1.45) return false;
  const variance = gaps.reduce((total, gapSize) => total + (gapSize - mean) ** 2, 0) / gaps.length;
  return Math.sqrt(variance) / mean <= 0.06;
}

function alignedLines(
  found: number[],
  expected: number[],
  spacing: number,
  y: number
): LineAnchor[] {
  if (found.length > expected.length || found.length < expected.length - 2) return [];
  let best: { error: number; offset: number } | null = null;
  for (let offset = 0; offset <= expected.length - found.length; offset += 1) {
    let error = 0;
    for (let index = 0; index < found.length; index += 1) {
      error += (found[index] - expected[offset + index]) ** 2;
    }
    if (!best || error < best.error) best = { error, offset };
  }
  if (!best || best.error / found.length > (spacing * 0.9) ** 2) return [];
  const offset = best.offset;
  return found.map((x, index) => ({ y, column: offset + index, x }));
}

function fitColumn(anchors: LineAnchor[], column: number): ColumnFit | null {
  const points = anchors.filter((anchor) => anchor.column === column);
  if (points.length < 2) return null;
  const meanY = points.reduce((total, point) => total + point.y, 0) / points.length;
  const meanX = points.reduce((total, point) => total + point.x, 0) / points.length;
  let variance = 0;
  let covariance = 0;
  for (const point of points) {
    variance += (point.y - meanY) ** 2;
    covariance += (point.y - meanY) * (point.x - meanX);
  }
  if (variance < 80 * 80) return null;
  const slope = covariance / variance;
  let residual = 0;
  for (const point of points) residual += (point.x - (meanX + slope * (point.y - meanY))) ** 2;
  if (Math.sqrt(residual / points.length) > 12) return null;
  return { slope, intercept: meanX - slope * meanY };
}

// The even grid can place the first row above the board, on the border.
// Move it down onto the horizontal line the columns agree on.
function alignedRows(image: ImageData, grid: LocatedGrid, columns: number[][]): number[] {
  const ys = grid.ys.slice();
  const spacing = gap(ys);
  const line = topGridLine(image, columns[0], ys[0], spacing);
  if (line !== null && line > ys[0] + spacing * 0.15 && line < ys[1] - spacing * 0.35) ys[0] = line;
  return ys;
}

function topGridLine(image: ImageData, xs: number[], y0: number, spacing: number): number | null {
  const reach = Math.max(4, Math.round(spacing * 0.28));
  const hits: number[] = [];
  const limit = Math.min(image.height - reach - 1, Math.round(y0 + spacing * 0.8));
  for (const x of xs) {
    for (let y = Math.max(reach, Math.round(y0)); y <= limit; y += 1) {
      const center = lumaAt(image, x, y);
      const sides = Math.min(lumaAt(image, x, y - reach), lumaAt(image, x, y + reach));
      if (sides - center < 16) continue;
      if (center > lumaAt(image, x, y - 2) || center > lumaAt(image, x, y + 2)) continue;
      hits.push(y);
      break;
    }
  }
  if (hits.length < Math.max(3, Math.floor(xs.length / 2))) return null;
  hits.sort((left, right) => left - right);
  if (hits[hits.length - 1] - hits[0] > spacing * 0.25) return null;
  return hits[Math.floor(hits.length / 2)];
}

function lumaAt(image: ImageData, x: number, y: number): number {
  const clampedX = Math.max(0, Math.min(image.width - 1, Math.round(x)));
  const clampedY = Math.max(0, Math.min(image.height - 1, Math.round(y)));
  const index = (clampedY * image.width + clampedX) * 4;
  const data = image.data;
  return 0.299 * data[index] + 0.587 * data[index + 1] + 0.114 * data[index + 2];
}
