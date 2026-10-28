import type { BoardSize } from '#lib/go/types';
import { isSelfIntersecting, orderCorners, type Quadrilateral } from './geometry';

export type LocatedGrid = {
  size: BoardSize;
  xs: number[];
  ys: number[];
};

const boardSizes: BoardSize[] = [9, 13, 19];

export type GridRegion = { left: number; top: number; right: number; bottom: number };

export function locateGrid(image: ImageData, region?: GridRegion): LocatedGrid | null {
  const horizontal = smooth(ridgeScores(image, 'x', region));
  const vertical = smooth(ridgeScores(image, 'y', region));
  const xSpacing = dominantSpacing(horizontal);
  const ySpacing = dominantSpacing(vertical);
  if (!xSpacing || !ySpacing) return null;
  if (xSpacing.quality < 0.18 || ySpacing.quality < 0.18) return null;
  if (
    Math.abs(xSpacing.spacing - ySpacing.spacing) / Math.max(xSpacing.spacing, ySpacing.spacing) >
    0.15
  ) {
    return null;
  }

  const xPeriod = xSpacing.spacing;
  const yPeriod = ySpacing.spacing;

  const fitted: {
    size: BoardSize;
    score: number;
    margin: number;
    xOffset: number;
    yOffset: number;
  }[] = [];

  for (const size of boardSizes) {
    const marginX = (image.width - (size - 1) * xPeriod) / (2 * xPeriod);
    const marginY = (image.height - (size - 1) * yPeriod) / (2 * yPeriod);
    if (marginX < 0.05 || marginX > 10 || marginY < 0.05 || marginY > 10) continue;
    const fittedX = fitLines(horizontal, size, xPeriod);
    const fittedY = fitLines(vertical, size, yPeriod);
    if (!fittedX || !fittedY || fittedX.score < 1 || fittedY.score < 1) continue;
    fitted.push({
      size,
      score: (fittedX.score + fittedY.score) / 2,
      margin: (marginX + marginY) / 2,
      xOffset: fittedX.offset,
      yOffset: fittedY.offset
    });
  }

  const bestScore = Math.max(0, ...fitted.map((candidate) => candidate.score));
  const fullFrame = fitted.filter(
    (candidate) => candidate.margin <= 2 && candidate.score >= bestScore * 0.4
  );
  const contenders =
    fullFrame.length > 0
      ? fullFrame
      : fitted.filter((candidate) => candidate.score >= bestScore * 0.65);
  const best = contenders.sort(
    (left, right) => left.margin - right.margin || right.score - left.score
  )[0];
  if (!best) return null;
  return {
    size: best.size,
    xs: refineLines(horizontal, best.xOffset, best.size, xPeriod),
    ys: refineLines(vertical, best.yOffset, best.size, yPeriod)
  };
}

export function gridFrame(image: ImageData, region?: GridRegion): Quadrilateral | null {
  const grid = locateGrid(image, region);
  if (!grid) return null;
  const outline = orderCorners(
    gridOutline(grid).map((point) => ({
      x: Math.min(image.width - 1, Math.max(0, point.x)),
      y: Math.min(image.height - 1, Math.max(0, point.y))
    }))
  );
  return isSelfIntersecting(outline) ? null : outline;
}

export function cornersForBoard(
  grid: LocatedGrid | null,
  wood: Quadrilateral | null
): Quadrilateral | null {
  if (!grid) return wood;
  if (wood && (woodFitsGrid(wood, grid) || gridLiesInsideBoard(wood, grid))) return wood;
  const outline = gridOutline(grid);
  return wood ? clampOutline(outline, wood) : outline;
}

function gridLiesInsideBoard(wood: Quadrilateral, grid: LocatedGrid): boolean {
  const box = boundsOf(wood);
  const spanX = grid.xs[grid.xs.length - 1] - grid.xs[0];
  const spanY = grid.ys[grid.ys.length - 1] - grid.ys[0];
  if (spanX <= 0 || spanY <= 0) return false;
  const scaleX = (box.right - box.left) / spanX;
  const scaleY = (box.bottom - box.top) / spanY;
  return scaleX >= 1 && scaleX <= 1.9 && scaleY >= 1 && scaleY <= 1.9;
}

function woodFitsGrid(wood: Quadrilateral, grid: LocatedGrid): boolean {
  const box = boundsOf(wood);
  const spacing = (grid.xs[1] - grid.xs[0] + (grid.ys[1] - grid.ys[0])) / 2;
  if (!(spacing > 0)) return false;
  const insets = [
    grid.xs[0] - box.left,
    box.right - grid.xs[grid.xs.length - 1],
    grid.ys[0] - box.top,
    box.bottom - grid.ys[grid.ys.length - 1]
  ];
  const plausible = insets.filter((inset) => inset >= spacing * 0.2 && inset <= spacing * 2).length;
  if (plausible === 4) return true;

  const inside =
    grid.ys.filter((position) => position >= box.top && position <= box.bottom).length +
    grid.xs.filter((position) => position >= box.left && position <= box.right).length;
  const positive = insets.filter((inset) => inset > 0).sort((left, right) => left - right);
  const median = positive[Math.floor((positive.length - 1) / 2)] ?? 0;
  return (
    inside >= (grid.xs.length + grid.ys.length) * 0.75 &&
    median >= spacing * 0.35 &&
    median <= spacing * 1.7
  );
}

function clampOutline(outline: Quadrilateral, wood: Quadrilateral): Quadrilateral {
  const box = boundsOf(wood);
  return orderCorners(
    outline.map((point) => ({
      x: Math.min(box.right, Math.max(box.left, point.x)),
      y: Math.min(box.bottom, Math.max(box.top, point.y))
    }))
  );
}

function boundsOf(corners: Quadrilateral): GridRegion {
  return {
    left: Math.min(...corners.map((point) => point.x)),
    right: Math.max(...corners.map((point) => point.x)),
    top: Math.min(...corners.map((point) => point.y)),
    bottom: Math.max(...corners.map((point) => point.y))
  };
}

export function gridOutline(grid: LocatedGrid): Quadrilateral {
  const spacing = (grid.xs[1] - grid.xs[0] + (grid.ys[1] - grid.ys[0])) / 2;
  const margin = spacing * 0.9;
  const left = grid.xs[0] - margin;
  const right = grid.xs[grid.xs.length - 1] + margin;
  const top = grid.ys[0] - margin;
  const bottom = grid.ys[grid.ys.length - 1] + margin;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom }
  ];
}

export function gridRegionFromCorners(corners: Quadrilateral): GridRegion {
  const box = boundsOf(corners);
  const insetX = (box.right - box.left) * 0.03;
  const insetY = (box.bottom - box.top) * 0.03;
  return {
    left: box.left + insetX,
    top: box.top + insetY,
    right: box.right - insetX,
    bottom: box.bottom - insetY
  };
}

function ridgeScores(image: ImageData, axis: 'x' | 'y', region?: GridRegion): Float64Array {
  const length = axis === 'x' ? image.width : image.height;
  const scores = new Float64Array(length);
  const gap = Math.max(2, Math.round(Math.min(image.width, image.height) / 180));
  const limit = axis === 'x' ? image.width : image.height;
  const other = axis === 'x' ? image.height : image.width;

  for (let position = gap; position < limit - gap; position += 1) {
    let count = 0;
    for (let cross = 0; cross < other; cross += 1) {
      const center = axis === 'x' ? luma(image, position, cross) : luma(image, cross, position);
      const before =
        axis === 'x' ? luma(image, position - gap, cross) : luma(image, cross, position - gap);
      const after =
        axis === 'x' ? luma(image, position + gap, cross) : luma(image, cross, position + gap);
      const x = axis === 'x' ? position : cross;
      const y = axis === 'x' ? cross : position;
      if (before - center > 10 && after - center > 10 && center > 12 && inRegion(region, x, y)) {
        count += 1;
      }
    }
    scores[position] = count;
  }
  return scores;
}

function dominantSpacing(scores: Float64Array): { spacing: number; quality: number } | null {
  const correlation = autocorrelation(scores);
  if (correlation[0] <= 0) return null;
  const low = Math.max(4, Math.floor(scores.length / 40));
  const high = Math.max(low + 1, Math.floor(scores.length / 7));
  let peak = 0;
  for (let lag = low; lag <= high; lag += 1) peak = Math.max(peak, correlation[lag]);
  if (peak <= 0) return null;

  for (let lag = low + 1; lag < high; lag += 1) {
    const localPeak =
      correlation[lag] >= correlation[lag - 1] && correlation[lag] >= correlation[lag + 1];
    if (!localPeak || correlation[lag] < peak * 0.85) continue;
    const spacing = refinePeak(correlation, lag);
    return { spacing, quality: correlation[lag] / correlation[0] };
  }
  return null;
}

function refineLines(
  scores: Float64Array,
  offset: number,
  count: number,
  spacing: number
): number[] {
  const fallback = Array.from({ length: count }, (_, index) => offset + index * spacing);
  const window = spacing * 0.35;
  const samples: { index: number; position: number; weight: number }[] = [];
  for (let index = 0; index < count; index += 1) {
    const predicted = offset + index * spacing;
    const start = Math.max(0, Math.round(predicted - window));
    const end = Math.min(scores.length - 1, Math.round(predicted + window));
    let position = predicted;
    let weight = -1;
    for (let cursor = start; cursor <= end; cursor += 1) {
      if (scores[cursor] > weight) {
        weight = scores[cursor];
        position = cursor;
      }
    }
    if (weight > 0) samples.push({ index, position, weight });
  }
  if (samples.length < count * 0.6) return fallback;

  let weightSum = 0;
  let indexSum = 0;
  let positionSum = 0;
  let indexSquare = 0;
  let indexPosition = 0;
  for (const sample of samples) {
    weightSum += sample.weight;
    indexSum += sample.weight * sample.index;
    positionSum += sample.weight * sample.position;
    indexSquare += sample.weight * sample.index * sample.index;
    indexPosition += sample.weight * sample.index * sample.position;
  }
  const denominator = weightSum * indexSquare - indexSum * indexSum;
  if (denominator === 0 || weightSum === 0) return fallback;
  const step = (weightSum * indexPosition - indexSum * positionSum) / denominator;
  const start = (positionSum - step * indexSum) / weightSum;
  const end = start + (count - 1) * step;
  if (
    step < spacing * 0.85 ||
    step > spacing * 1.15 ||
    start < -spacing ||
    end > scores.length - 1 + spacing
  ) {
    return fallback;
  }
  return Array.from({ length: count }, (_, index) => start + index * step);
}

function fitLines(
  scores: Float64Array,
  count: number,
  spacing: number
): { offset: number; score: number } | null {
  const span = (count - 1) * spacing;
  const maxOffset = scores.length - 1 - span;
  if (maxOffset < 0) return null;
  const candidates: { offset: number; score: number; first: number; last: number }[] = [];
  for (let offset = 0; offset <= maxOffset + 0.001; offset += 0.5) {
    let total = 0;
    let first = 0;
    let last = 0;
    for (let index = 0; index < count; index += 1) {
      const position = Math.round(offset + index * spacing);
      const score = scores[Math.max(0, Math.min(scores.length - 1, position))];
      total += score;
      if (index === 0) first = score;
      if (index === count - 1) last = score;
    }
    const score = total / count;
    candidates.push({ offset, score, first, last });
  }
  const anchored = candidates.filter(
    (candidate) =>
      candidate.first >= candidate.score * 0.35 && candidate.last >= candidate.score * 0.35
  );
  const pool = anchored.length > 0 ? anchored : candidates;
  const best = pool.reduce((bestScore, candidate) =>
    candidate.score > bestScore.score ? candidate : bestScore
  );
  const balanced = pool
    .filter((candidate) => candidate.score >= best.score * 0.88)
    .sort((left, right) => {
      const imbalance = (offset: number) =>
        Math.abs(offset - (scores.length - 1 - (offset + span)));
      return imbalance(left.offset) - imbalance(right.offset) || right.score - left.score;
    })[0];
  if (!balanced) return null;
  const imbalance = (offset: number) => Math.abs(offset - (scores.length - 1 - (offset + span)));
  return imbalance(best.offset) - imbalance(balanced.offset) >= spacing ? balanced : best;
}

function autocorrelation(values: Float64Array): Float64Array {
  let mean = 0;
  for (const value of values) mean += value;
  mean /= values.length;
  const centered = new Float64Array(values.length);
  for (let index = 0; index < values.length; index += 1) centered[index] = values[index] - mean;

  const correlation = new Float64Array(values.length);
  for (let lag = 0; lag < values.length; lag += 1) {
    let sum = 0;
    for (let index = 0; index < values.length - lag; index += 1) {
      sum += centered[index] * centered[index + lag];
    }
    correlation[lag] = sum;
  }
  return correlation;
}

function refinePeak(correlation: Float64Array, lag: number): number {
  if (lag <= 0 || lag >= correlation.length - 1) return lag;
  const left = correlation[lag - 1];
  const mid = correlation[lag];
  const right = correlation[lag + 1];
  const denominator = left - 2 * mid + right;
  if (denominator === 0) return lag;
  return lag + Math.max(-0.5, Math.min(0.5, (0.5 * (left - right)) / denominator));
}

function smooth(values: Float64Array): Float64Array {
  const smoothed = new Float64Array(values.length);
  for (let index = 0; index < values.length; index += 1) {
    const before = values[Math.max(0, index - 1)];
    const after = values[Math.min(values.length - 1, index + 1)];
    smoothed[index] = (before + values[index] * 2 + after) / 4;
  }
  return smoothed;
}

function inRegion(region: GridRegion | undefined, x: number, y: number): boolean {
  if (!region) return true;
  return x >= region.left && x <= region.right && y >= region.top && y <= region.bottom;
}

function luma(image: ImageData, x: number, y: number): number {
  const offset = (y * image.width + x) * 4;
  return (
    image.data[offset] * 0.2126 + image.data[offset + 1] * 0.7152 + image.data[offset + 2] * 0.0722
  );
}
