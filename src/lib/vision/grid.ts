import type { BoardSize } from '#lib/go/types';
import { isSelfIntersecting, orderCorners, type Quadrilateral } from './geometry';

export type LocatedGrid = {
  size: BoardSize;
  xs: number[];
  ys: number[];
};

const boardSizes: BoardSize[] = [9, 13, 19];

export function locateGrid(image: ImageData): LocatedGrid | null {
  const horizontal = smooth(ridgeScores(image, 'x'));
  const vertical = smooth(ridgeScores(image, 'y'));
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
  const fromLines = gridFromRuns(horizontal, vertical, xPeriod, yPeriod);
  if (fromLines) return fromLines;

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
  const best = fitted
    .filter((candidate) => candidate.score >= bestScore * 0.65)
    .sort((left, right) => left.margin - right.margin || right.score - left.score)[0];
  if (!best) return null;
  return {
    size: best.size,
    xs: Array.from({ length: best.size }, (_, index) => best.xOffset + index * xPeriod),
    ys: Array.from({ length: best.size }, (_, index) => best.yOffset + index * yPeriod)
  };
}

export function gridFrame(image: ImageData): Quadrilateral | null {
  const grid = locateGrid(image);
  if (!grid) return null;
  const outline = orderCorners(
    gridOutline(grid).map((point) => ({
      x: Math.min(image.width - 1, Math.max(0, point.x)),
      y: Math.min(image.height - 1, Math.max(0, point.y))
    }))
  );
  return isSelfIntersecting(outline) ? null : outline;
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

function ridgeScores(image: ImageData, axis: 'x' | 'y'): Float64Array {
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
      if (before - center > 10 && after - center > 10 && center > 12) count += 1;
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

function gridFromRuns(
  horizontal: Float64Array,
  vertical: Float64Array,
  xPeriod: number,
  yPeriod: number
): LocatedGrid | null {
  const xRun = strongRun(horizontal, xPeriod);
  const yRun = strongRun(vertical, yPeriod);
  if (!xRun || !yRun) return null;
  const size = sizeFromCount(xRun.count);
  if (!size || size !== sizeFromCount(yRun.count)) return null;
  const fittedX = fitLines(horizontal, size, xPeriod);
  const fittedY = fitLines(vertical, size, yPeriod);
  if (!fittedX || !fittedY) return null;
  return {
    size,
    xs: spanLines(xRun, fittedX.offset, size, xPeriod, horizontal.length),
    ys: spanLines(yRun, fittedY.offset, size, yPeriod, vertical.length)
  };
}

function spanLines(
  run: { start: number; count: number },
  offset: number,
  size: number,
  spacing: number,
  length: number
): number[] {
  const runEnd = run.start + (run.count - 1) * spacing;
  const fittedEnd = offset + (size - 1) * spacing;
  let start = Math.min(offset, run.start);
  let end = Math.max(fittedEnd, runEnd);
  if (offset - start < spacing * 0.75 && end - fittedEnd < spacing * 0.75) {
    start = offset;
    end = fittedEnd;
  }
  const step = size > 1 ? (end - start) / (size - 1) : spacing;
  if (step > spacing * 1.2 || step < spacing * 0.85 || end >= length || start < 0) {
    start = offset;
    end = fittedEnd;
  }
  const used = size > 1 ? (end - start) / (size - 1) : 0;
  return Array.from({ length: size }, (_, index) => start + index * used);
}

function sizeFromCount(count: number): BoardSize | null {
  if (count >= 17 && count <= 21) return 19;
  if (count >= 11 && count <= 14) return 13;
  if (count >= 8 && count <= 10) return 9;
  return null;
}

function strongRun(scores: Float64Array, spacing: number): { start: number; count: number } | null {
  if (spacing < 4) return null;
  let bestOffset = 0;
  let bestMean = -1;
  for (let offset = 0; offset < spacing; offset += 0.5) {
    let total = 0;
    let count = 0;
    for (let position = offset; position < scores.length; position += spacing) {
      total += nearbyScore(scores, position);
      count += 1;
    }
    if (count >= 8 && total / count > bestMean) {
      bestMean = total / count;
      bestOffset = offset;
    }
  }
  if (bestMean <= 0) return null;

  const samples: { position: number; score: number }[] = [];
  for (let position = bestOffset; position < scores.length; position += spacing) {
    samples.push({ position, score: nearbyScore(scores, position) });
  }
  const peak = samples.reduce((best, sample) => Math.max(best, sample.score), 0);
  if (peak <= 0) return null;
  const strong = samples.map((sample) => sample.score >= peak * 0.4);
  const start = strong.findIndex(Boolean);
  if (start < 0) return null;
  let end = strong.length - 1;
  while (end > start && !strong[end]) end -= 1;
  return { start: samples[start].position, count: end - start + 1 };
}

function nearbyScore(scores: Float64Array, position: number): number {
  const center = Math.round(position);
  let best = 0;
  for (let delta = -2; delta <= 2; delta += 1) {
    const index = center + delta;
    if (index >= 0 && index < scores.length) best = Math.max(best, scores[index]);
  }
  return best;
}

function fitLines(
  scores: Float64Array,
  count: number,
  spacing: number
): { offset: number; score: number } | null {
  const span = (count - 1) * spacing;
  const maxOffset = scores.length - 1 - span;
  if (maxOffset < 0) return null;
  const candidates: { offset: number; score: number }[] = [];
  for (let offset = 0; offset <= maxOffset + 0.001; offset += 0.5) {
    let total = 0;
    for (let index = 0; index < count; index += 1) {
      const position = Math.round(offset + index * spacing);
      total += scores[Math.max(0, Math.min(scores.length - 1, position))];
    }
    candidates.push({ offset, score: total / count });
  }
  const best = candidates.reduce((bestScore, candidate) =>
    candidate.score > bestScore.score ? candidate : bestScore
  );
  const balanced = candidates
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

function luma(image: ImageData, x: number, y: number): number {
  const offset = (y * image.width + x) * 4;
  return (
    image.data[offset] * 0.2126 + image.data[offset + 1] * 0.7152 + image.data[offset + 2] * 0.0722
  );
}
