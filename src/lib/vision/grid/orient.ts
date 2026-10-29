import type { Quadrilateral } from '../geometry/quad';
import { locateGrid, type LocatedGrid } from './locate';
import { gridOutline } from './outline';

// Axis-aligned ridges miss a board that is turned more than a few degrees.
// Search that turn, then map the lattice back onto the original photo.
export function orientedCorners(image: ImageData): Quadrilateral | null {
  if (typeof ImageData === 'undefined') return null;
  const previewWidth = Math.min(image.width, 640);
  const preview = previewWidth === image.width ? image : scaleImage(image, previewWidth);
  const coarse = bestAngle(preview, range(-20, 20, 2));
  if (!coarse) return null;
  const fine = bestAngle(preview, [coarse.angle - 1, coarse.angle, coarse.angle + 1]);
  const angle = fine?.angle ?? coarse.angle;
  if (Math.abs(angle) < 2) return null;

  const radians = (angle * Math.PI) / 180;
  const turned = rotateImage(image, radians);
  const grid = locateGrid(turned, undefined, { sharePeriod: true });
  if (!grid || gridScore(grid, turned) === 0) return null;
  const outline = measuredOutline(turned, grid) ?? expandedOutline(grid, turned);
  return outline.map((point) =>
    unrotate(point, image.width, image.height, radians)
  ) as Quadrilateral;
}

// Equal spacing drifts when the photo is in perspective. The printed lines are
// the dark dips in the empty parts of the card; the outer ones are the quad.
function measuredOutline(image: ImageData, grid: LocatedGrid): Quadrilateral | null {
  const box = paperBox(image, grid);
  if (!box) return null;
  const ys = bandMinima(image, 'y', box.left + box.width * 0.08, box.left + box.width * 0.22);
  let best: Quadrilateral | null = null;
  let bestScore = Infinity;
  for (const count of [9, 13, 19]) {
    const rows = smoothRun(ys, count);
    if (!rows || rows.score > 2) continue;
    const bands: { y: number; xs: number[] }[] = [];
    for (let index = 0; index < rows.positions.length - 1; index += 1) {
      const gap = rows.positions[index + 1] - rows.positions[index];
      bands.push({
        y: (rows.positions[index] + rows.positions[index + 1]) / 2,
        xs: bandMinima(
          image,
          'x',
          rows.positions[index] + gap * 0.3,
          rows.positions[index] + gap * 0.7
        )
      });
    }
    const corners = trackedCorners(image, rows.positions, bands, count);
    if (!corners || rows.score >= bestScore) continue;
    bestScore = rows.score;
    best = corners;
  }
  return best;
}

// Vertical lines lean as they recede. Follow each one through the empty rows
// and use the outer intersections, so the warp removes that perspective.
function trackedCorners(
  image: ImageData,
  rows: number[],
  bands: { y: number; xs: number[] }[],
  count: number
): Quadrilateral | null {
  let reference: { positions: number[]; score: number; y: number } | null = null;
  for (const band of bands) {
    const run = smoothRun(band.xs, count);
    if (!run || (reference && run.score >= reference.score)) continue;
    reference = { positions: run.positions, score: run.score, y: band.y };
  }
  if (!reference || reference.score > 2) return null;
  const spacing = (reference.positions[count - 1] - reference.positions[0]) / (count - 1);
  const samples = reference.positions.map((x) => [{ y: reference.y, x }]);
  const pending = bands
    .filter((band) => band.y !== reference.y)
    .sort((left, right) => Math.abs(left.y - reference.y) - Math.abs(right.y - reference.y));
  for (const band of pending) {
    const used = new Set<number>();
    for (let index = 0; index < count; index += 1) {
      const expected = lineAt(samples[index], band.y);
      let chosen = -1;
      let chosenDistance = spacing * 0.45;
      for (let candidate = 0; candidate < band.xs.length; candidate += 1) {
        if (used.has(candidate)) continue;
        const distance = Math.abs(band.xs[candidate] - expected);
        if (distance >= chosenDistance) continue;
        chosenDistance = distance;
        chosen = candidate;
      }
      if (chosen < 0) continue;
      used.add(chosen);
      samples[index].push({ y: band.y, x: band.xs[chosen] });
    }
  }
  const top = rows[0];
  const bottom = rows[rows.length - 1];
  const margin = spacing * 0.85;
  const clamp = (value: number, limit: number) => Math.max(0, Math.min(limit - 1, value));
  return [
    {
      x: clamp(lineAt(samples[0], top) - margin, image.width),
      y: clamp(top - margin, image.height)
    },
    {
      x: clamp(lineAt(samples[count - 1], top) + margin, image.width),
      y: clamp(top - margin, image.height)
    },
    {
      x: clamp(lineAt(samples[count - 1], bottom) + margin, image.width),
      y: clamp(bottom + margin, image.height)
    },
    {
      x: clamp(lineAt(samples[0], bottom) - margin, image.width),
      y: clamp(bottom + margin, image.height)
    }
  ];
}

function lineAt(samples: { y: number; x: number }[], y: number): number {
  if (samples.length === 1) return samples[0].x;
  let sumY = 0;
  let sumX = 0;
  let sumYY = 0;
  let sumYX = 0;
  for (const sample of samples) {
    sumY += sample.y;
    sumX += sample.x;
    sumYY += sample.y * sample.y;
    sumYX += sample.y * sample.x;
  }
  const denom = samples.length * sumYY - sumY * sumY;
  if (Math.abs(denom) < 1) return sumX / samples.length;
  const slope = (samples.length * sumYX - sumY * sumX) / denom;
  const intercept = (sumX - slope * sumY) / samples.length;
  return intercept + slope * y;
}

function paperBox(
  image: ImageData,
  grid: LocatedGrid
): { left: number; top: number; width: number; height: number } | null {
  const bright = (x: number, y: number) => {
    const offset = (y * image.width + x) * 4;
    return (
      image.data[offset] * 0.2126 +
        image.data[offset + 1] * 0.7152 +
        image.data[offset + 2] * 0.0722 >=
      130
    );
  };
  const seen = new Uint8Array(image.width * image.height);
  const spacing = grid.xs[1] - grid.xs[0];
  const stack = [Math.round(grid.xs[0] + spacing * 0.5), Math.round(grid.ys[0] + spacing * 0.5)];
  let left = image.width;
  let right = 0;
  let top = image.height;
  let bottom = 0;
  while (stack.length > 0) {
    const y = stack.pop() ?? 0;
    const x = stack.pop() ?? 0;
    if (x < 0 || y < 0 || x >= image.width || y >= image.height) continue;
    const index = y * image.width + x;
    if (seen[index] || !bright(x, y)) continue;
    seen[index] = 1;
    left = Math.min(left, x);
    right = Math.max(right, x);
    top = Math.min(top, y);
    bottom = Math.max(bottom, y);
    stack.push(x + 1, y, x - 1, y, x, y + 1, x, y - 1);
  }
  if (right - left < image.width * 0.4 || bottom - top < image.height * 0.3) return null;
  return { left, top, width: right - left, height: bottom - top };
}

function smoothRun(
  positions: number[],
  count: number
): { positions: number[]; score: number } | null {
  if (positions.length < count) return null;
  let best: { positions: number[]; score: number } | null = null;
  for (let start = 0; start <= positions.length - count; start += 1) {
    const window = positions.slice(start, start + count);
    const gaps = window.slice(1).map((position, index) => position - window[index]);
    const mean = gaps.reduce((total, gap) => total + gap, 0) / gaps.length;
    if (mean < 40) continue;
    let score = 0;
    for (let index = 1; index < gaps.length; index += 1) {
      const change = Math.abs(gaps[index] - gaps[index - 1]) / gaps[index - 1];
      score += change > 0.2 ? 5 + change : change;
    }
    if (!best || score < best.score) best = { positions: window, score };
  }
  return best;
}

function bandMinima(image: ImageData, axis: 'x' | 'y', from: number, to: number): number[] {
  const limit = axis === 'x' ? image.width : image.height;
  const values: number[] = [];
  for (let position = 0; position < limit; position += 1) {
    let total = 0;
    let count = 0;
    const end = axis === 'x' ? image.height : image.width;
    for (
      let cross = Math.max(0, Math.round(from));
      cross <= Math.min(end - 1, Math.round(to));
      cross += 2
    ) {
      const x = axis === 'x' ? position : cross;
      const y = axis === 'x' ? cross : position;
      const offset = (y * image.width + x) * 4;
      total +=
        image.data[offset] * 0.2126 +
        image.data[offset + 1] * 0.7152 +
        image.data[offset + 2] * 0.0722;
      count += 1;
    }
    values.push(count === 0 ? 255 : total / count);
  }
  const found: number[] = [];
  for (let index = 4; index < values.length - 4; index += 1) {
    if (values[index] > 150) continue;
    if (
      values[index] <= values[index - 1] &&
      values[index] <= values[index + 1] &&
      values[index] < values[index - 4] - 5 &&
      values[index] < values[index + 4] - 5 &&
      (found.length === 0 || index - found[found.length - 1] > 30)
    ) {
      found.push(index);
    }
  }
  return found;
}

// The first lattice often sits on the stones and misses faint outer lines.
// A wider margin keeps those lines in the warp so the refit can use them.
function expandedOutline(grid: LocatedGrid, image: ImageData): Quadrilateral {
  const tight = gridOutline(grid);
  const spacing = (grid.xs[1] - grid.xs[0] + (grid.ys[1] - grid.ys[0])) / 2;
  const extra = spacing * 1.6;
  const clamp = (value: number, limit: number) => Math.max(0, Math.min(limit - 1, value));
  return [
    { x: clamp(tight[0].x - extra, image.width), y: clamp(tight[0].y - extra, image.height) },
    { x: clamp(tight[1].x + extra, image.width), y: clamp(tight[1].y - extra, image.height) },
    { x: clamp(tight[2].x + extra, image.width), y: clamp(tight[2].y + extra, image.height) },
    { x: clamp(tight[3].x - extra, image.width), y: clamp(tight[3].y + extra, image.height) }
  ];
}

function bestAngle(image: ImageData, angles: number[]): { angle: number; score: number } | null {
  let best: { angle: number; score: number } | null = null;
  for (const angle of angles) {
    if (angle === 0) continue;
    const grid = locateGrid(rotateImage(image, (angle * Math.PI) / 180), undefined, {
      sharePeriod: true
    });
    if (!grid) continue;
    const score = gridScore(grid, image);
    if (score === 0) continue;
    if (!best || score > best.score) best = { angle, score };
  }
  return best;
}

function gridScore(grid: LocatedGrid, image: ImageData): number {
  const stepX = grid.xs[1] - grid.xs[0];
  const stepY = grid.ys[1] - grid.ys[0];
  if (!(stepX > 0) || !(stepY > 0)) return 0;
  const agree = Math.min(stepX, stepY) / Math.max(stepX, stepY);
  const spanX = (grid.xs[grid.xs.length - 1] - grid.xs[0]) / image.width;
  const spanY = (grid.ys[grid.ys.length - 1] - grid.ys[0]) / image.height;
  const span = Math.min(spanX, spanY);
  // A shorter period can fill the frame with a 13-line harmonic of a 9-line board.
  // The real lattice is the longest period that still covers the board.
  if (agree < 0.9 || span < 0.4) return 0;
  return (stepX + stepY) / 2;
}

function range(start: number, end: number, step: number): number[] {
  const values: number[] = [];
  for (let value = start; value <= end; value += step) values.push(value);
  return values;
}

function scaleImage(image: ImageData, width: number): ImageData {
  const height = Math.max(1, Math.round((image.height * width) / image.width));
  const data = new Uint8ClampedArray(width * height * 4);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const sourceX = Math.min(image.width - 1, Math.round((x * image.width) / width));
      const sourceY = Math.min(image.height - 1, Math.round((y * image.height) / height));
      const from = (sourceY * image.width + sourceX) * 4;
      data.set(image.data.subarray(from, from + 4), (y * width + x) * 4);
    }
  }
  return new ImageData(data, width, height);
}

function rotateImage(image: ImageData, radians: number): ImageData {
  const data = new Uint8ClampedArray(image.data.length);
  for (let index = 3; index < data.length; index += 4) data[index] = 255;
  const centerX = image.width / 2;
  const centerY = image.height / 2;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      const sourceX = Math.round(centerX + (x - centerX) * cosine + (y - centerY) * sine);
      const sourceY = Math.round(centerY - (x - centerX) * sine + (y - centerY) * cosine);
      if (sourceX < 0 || sourceY < 0 || sourceX >= image.width || sourceY >= image.height) continue;
      const to = (y * image.width + x) * 4;
      data.set(
        image.data.subarray(
          sourceX * 4 + sourceY * image.width * 4,
          sourceX * 4 + sourceY * image.width * 4 + 4
        ),
        to
      );
    }
  }
  return new ImageData(data, image.width, image.height);
}

function unrotate(
  point: { x: number; y: number },
  width: number,
  height: number,
  radians: number
): { x: number; y: number } {
  const centerX = width / 2;
  const centerY = height / 2;
  const cosine = Math.cos(radians);
  const sine = Math.sin(radians);
  return {
    x: centerX + (point.x - centerX) * cosine + (point.y - centerY) * sine,
    y: centerY - (point.x - centerX) * sine + (point.y - centerY) * cosine
  };
}
