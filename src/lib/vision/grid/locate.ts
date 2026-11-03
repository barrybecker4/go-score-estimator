import type { BoardSize } from '#lib/go/types';
import { rgbAt } from '../pixels';
import { median, rgbLightness, sampleIntersection } from '../stones/lightness';
import { dominantSpacing, fitLines, peaksNear, refineLines, spacingPeaks } from './lines';
import { ridgeScores, smooth, thinPeaks } from './ridges';

export type LocatedGrid = {
  size: BoardSize;
  xs: number[];
  ys: number[];
};

export type GridRegion = { left: number; top: number; right: number; bottom: number };

const boardSizes: BoardSize[] = [9, 13, 19];

type GridCandidate = {
  size: BoardSize;
  score: number;
  margin: number;
  xOffset: number;
  yOffset: number;
};

export type LocateGridOptions = {
  sharePeriod?: boolean;
  size?: BoardSize;
};

export function locateGrid(
  image: ImageData,
  region?: GridRegion,
  options?: LocateGridOptions
): LocatedGrid | null {
  const horizontal = smooth(ridgeScores(image, 'x', region));
  const vertical = smooth(ridgeScores(image, 'y', region));
  // Exact sampling when the lines are already sharp. A carpet weave has no
  // raw period, and the thin peaks that remain are a pixel or two off the
  // spacing estimate, so those lines are sampled with a little slack.
  const located =
    fitGrid(image, horizontal, vertical, 0, options) ??
    fitGrid(image, thinPeaks(horizontal), thinPeaks(vertical), 0.06, options);
  if (region && !located) return null;
  if (image.width !== image.height) {
    if (!located) return null;
    return snapPhase(image, horizontal, vertical, located);
  }
  const snapped = located ? snapPhase(image, horizontal, vertical, located) : null;
  const searched = searchFillingLattices(image, snapped, horizontal, vertical, options?.size);
  if (!searched) return null;
  const placed = marginGrid(image, searched) ?? searched;
  const ridged = followRidgeLines(placed, horizontal, vertical);
  const sparse = snapSparsePhase(image, ridged, horizontal, vertical);
  return snapHalfCellPhase(image, sparse);
}

function searchFillingLattices(
  image: ImageData,
  current: LocatedGrid | null,
  horizontal: Float64Array,
  vertical: Float64Array,
  requiredSize?: BoardSize
): LocatedGrid | null {
  if (!current) {
    if (Math.min(image.width, image.height) < 32) return null;
    if (!hasLines(horizontal) || !hasLines(vertical)) return null;
  }
  // Wide stone bodies raise the raw ridge. Thin peaks are the grid lines.
  const xLines = thinPeaks(horizontal);
  const yLines = thinPeaks(vertical);
  const bestBySize = new Map<BoardSize, { grid: LocatedGrid; score: number }>();
  const consider = (grid: LocatedGrid) => {
    if (requiredSize && grid.size !== requiredSize) return;
    const score = ridgeLatticeScore(xLines, yLines, grid);
    const previous = bestBySize.get(grid.size);
    if (!previous || score > previous.score) bestBySize.set(grid.size, { grid, score });
  };
  if (current) consider(current);
  const sizes = requiredSize ? [requiredSize] : boardSizes;
  for (const size of sizes) {
    for (let margin = 0.2; margin <= 1.5; margin += 0.02) {
      consider(evenGrid(size, image.width, margin));
    }
  }

  const currentScore = current ? ridgeLatticeScore(xLines, yLines, current) : 0;
  const side = image.width;
  const ranked = [...bestBySize.values()].sort((left, right) => right.score - left.score);
  for (const candidate of ranked) {
    if (current && candidate.grid.size === current.size) return current;
    const lines = candidate.grid.xs.length + candidate.grid.ys.length;
    const floor = lines * side * 0.04;
    if (candidate.score < floor) continue;
    if (current && growsWithoutStones(image, candidate, bestBySize)) continue;
    if (current && candidate.score < currentScore * 1.15) continue;
    // Extra lines that barely touch a ridge raise the total without being a
    // denser grid. A real larger board matches the smaller one's line strength.
    if (
      current &&
      candidate.grid.size > current.size &&
      candidate.score / lines < (currentScore / (current.xs.length + current.ys.length)) * 0.9
    ) {
      continue;
    }
    return alignLattice(xLines, yLines, candidate.grid);
  }
  return current;
}

function hasLines(scores: Float64Array): boolean {
  let total = 0;
  for (const value of scores) total += value;
  return total > scores.length * 0.5;
}

function ridgeLatticeScore(
  horizontal: Float64Array,
  vertical: Float64Array,
  grid: LocatedGrid
): number {
  return peakSupport(horizontal, grid.xs) + peakSupport(vertical, grid.ys);
}

function peakSupport(scores: Float64Array, positions: number[]): number {
  let total = 0;
  for (const position of positions) {
    const index = Math.round(position);
    let best = 0;
    for (let offset = -2; offset <= 2; offset += 1) {
      const at = index + offset;
      if (at >= 0 && at < scores.length) best = Math.max(best, scores[at]);
    }
    total += best;
  }
  return total;
}

// The margin loop is coarser than a pixel. Slide the winning comb onto the ridges.
function alignLattice(
  horizontal: Float64Array,
  vertical: Float64Array,
  grid: LocatedGrid
): LocatedGrid {
  return {
    size: grid.size,
    xs: alignPhase(horizontal, grid.xs),
    ys: alignPhase(vertical, grid.ys)
  };
}

function alignPhase(scores: Float64Array, positions: number[]): number[] {
  const spacing = positions.length > 1 ? positions[1] - positions[0] : 0;
  if (!(spacing > 0)) return positions;
  const limit = spacing * 0.45;
  let bestShift = 0;
  let best = peakSupport(scores, positions);
  for (let shift = -limit; shift <= limit; shift += 0.5) {
    const support = peakSupport(
      scores,
      positions.map((position) => position + shift)
    );
    if (support > best) {
      best = support;
      bestShift = shift;
    }
  }
  return positions.map((position) => position + bestShift);
}

function growsWithoutStones(
  image: ImageData,
  candidate: { grid: LocatedGrid; score: number },
  bestBySize: ReadonlyMap<BoardSize, { grid: LocatedGrid; score: number }>
): boolean {
  for (const [size, smaller] of bestBySize) {
    if (size >= candidate.grid.size || smaller.score < 2) continue;
    if (stoneCenterScore(image, smaller.grid.xs, smaller.grid.ys) < 8) continue;
    const outside = strongStonesOutside(
      image,
      candidate.grid.xs,
      candidate.grid.ys,
      smaller.grid.xs,
      smaller.grid.ys
    );
    if (outside < 2) return true;
  }
  return false;
}

// A sheet edge one spacing outside the grid can outscore a faint outer line.
// If an outer line separates two materials, slide inward onto the grid.
function snapPhase(
  image: ImageData,
  horizontal: Float64Array,
  vertical: Float64Array,
  grid: LocatedGrid
): LocatedGrid {
  return {
    size: grid.size,
    xs: shiftOffEdge(image, horizontal, grid.xs, 'x'),
    ys: shiftOffEdge(image, vertical, grid.ys, 'y')
  };
}

function shiftOffEdge(
  image: ImageData,
  scores: Float64Array,
  positions: number[],
  axis: 'x' | 'y'
): number[] {
  const step = positions[1] - positions[0];
  if (!(step > 0)) return positions;
  const length = axis === 'x' ? image.width : image.height;
  // A grid that already reaches the frame is the rectified board. Sliding it
  // again walks off the lines onto the margin.
  const inset = Math.min(positions[0], length - 1 - positions[positions.length - 1]);
  if (inset < step) return positions;
  const startIsEdge = materialEdge(image, positions, positions[0], axis, true);
  const endIsEdge = materialEdge(image, positions, positions[positions.length - 1], axis, false);
  const direction = endIsEdge && !startIsEdge ? -1 : startIsEdge && !endIsEdge ? 1 : 0;
  if (direction === 0) return positions;
  const arriving = direction === -1 ? positions[positions.length - 2] : positions[1];
  // The real outer line of a board on a dark table is an edge, but the next
  // line in is still on the board. A sheet border one spacing too far out
  // leaves the true outer line on that same edge, so both are boundaries.
  if (!materialEdge(image, positions, arriving, axis, direction === 1)) return positions;
  const shifted = positions.map((position) => position + direction * step);
  if (!onImage(shifted, length, step)) return positions;
  if (lineSupport(scores, shifted) < lineSupport(scores, positions) * 0.55) return positions;
  return shifted;
}

function materialEdge(
  image: ImageData,
  positions: number[],
  end: number,
  axis: 'x' | 'y',
  atStart: boolean
): boolean {
  const step = Math.abs(positions[1] - positions[0]);
  if (!(step > 0)) return false;
  const inward = atStart ? 1 : -1;
  const inside = bandLuma(image, end + inward * step * 0.45, axis);
  const outside = bandLuma(image, end - inward * step * 0.45, axis);
  return inside - outside > 18;
}

function bandLuma(image: ImageData, position: number, axis: 'x' | 'y'): number {
  const span = axis === 'y' ? image.width : image.height;
  const start = Math.round(span * 0.25);
  const end = Math.round(span * 0.75);
  let total = 0;
  let count = 0;
  for (let cross = start; cross < end; cross += 4) {
    const x = axis === 'y' ? cross : Math.round(position);
    const y = axis === 'y' ? Math.round(position) : cross;
    const pixel = rgbAt(
      image,
      Math.max(0, Math.min(image.width - 1, x)),
      Math.max(0, Math.min(image.height - 1, y))
    );
    total += pixel.red * 0.2126 + pixel.green * 0.7152 + pixel.blue * 0.0722;
    count += 1;
  }
  return count === 0 ? 0 : total / count;
}

function onImage(positions: number[], length: number, step: number): boolean {
  return positions[0] >= -step * 0.2 && positions[positions.length - 1] <= length - 1 + step * 0.2;
}

function lineSupport(scores: Float64Array, positions: number[]): number {
  let total = 0;
  for (const position of positions) {
    const index = Math.round(position);
    if (index >= 0 && index < scores.length) total += scores[index];
  }
  return total;
}

// The warp leaves a margin around the outer lines, but the refit can sit on
// stone edges instead of that margin. A centered comb wins when it puts more
// intersections on stone centers.
function followRidgeLines(
  grid: LocatedGrid,
  horizontal: Float64Array,
  vertical: Float64Array
): LocatedGrid {
  return {
    size: grid.size,
    xs: ridgeRun(horizontal, grid.xs) ?? grid.xs,
    ys: ridgeRun(vertical, grid.ys) ?? grid.ys
  };
}

// Sparse boards: a sheet border can win the ridge score by one spacing while
// the stones sit on the true lattice. Crowded boards look stone-like at every
// phase, so only snap when most intersections are empty.
function snapSparsePhase(
  image: ImageData,
  grid: LocatedGrid,
  horizontal: Float64Array,
  vertical: Float64Array
): LocatedGrid {
  const xStep = grid.xs.length > 1 ? grid.xs[1] - grid.xs[0] : 0;
  const yStep = grid.ys.length > 1 ? grid.ys[1] - grid.ys[0] : 0;
  if (!(xStep > 0) || !(yStep > 0)) return grid;
  const xLines = thinPeaks(horizontal);
  const yLines = thinPeaks(vertical);
  const current = sparsePhaseScore(image, grid.xs, grid.ys);
  if (current.stones > grid.size * grid.size * 0.3) return grid;
  if (current.clear < grid.size * 2) return grid;
  const currentRidge = ridgeLatticeScore(xLines, yLines, grid);
  let best = grid;
  let bestClear = current.clear;
  for (let shiftX = -2; shiftX <= 2; shiftX += 1) {
    for (let shiftY = -2; shiftY <= 2; shiftY += 1) {
      if (shiftX === 0 && shiftY === 0) continue;
      const xs = grid.xs.map((position) => position + shiftX * xStep);
      const ys = grid.ys.map((position) => position + shiftY * yStep);
      if (!onImage(xs, image.width, xStep) || !onImage(ys, image.height, yStep)) continue;
      const ridge = ridgeLatticeScore(xLines, yLines, { size: grid.size, xs, ys });
      if (ridge < currentRidge * 0.97) continue;
      const next = sparsePhaseScore(image, xs, ys);
      if (next.clear > bestClear) {
        bestClear = next.clear;
        best = { size: grid.size, xs, ys };
      }
    }
  }
  if (bestClear < current.clear + 4 || bestClear < current.clear * 1.08) return grid;
  return best;
}

// Ridge fitting can lock onto a half-spacing phase when stone edges outscore
// the printed lines. That wrong comb usually sits too close to one edge and
// too far from the other. Only then slide by half a cell onto stone centers.
function snapHalfCellPhase(image: ImageData, grid: LocatedGrid): LocatedGrid {
  const xStep = grid.xs.length > 1 ? grid.xs[1] - grid.xs[0] : 0;
  const yStep = grid.ys.length > 1 ? grid.ys[1] - grid.ys[0] : 0;
  if (!(xStep > 0) || !(yStep > 0)) return grid;
  if (!halfCellMargins(grid, image.width, image.height, xStep, yStep)) return grid;
  const current = stoneCenterScore(image, grid.xs, grid.ys);
  if (current < grid.size * 2) return grid;
  let best = grid;
  let bestScore = current;
  for (const shiftX of [-0.5, 0, 0.5]) {
    for (const shiftY of [-0.5, 0, 0.5]) {
      if (shiftX === 0 && shiftY === 0) continue;
      const xs = grid.xs.map((position) => position + shiftX * xStep);
      const ys = grid.ys.map((position) => position + shiftY * yStep);
      if (!onImage(xs, image.width, xStep) || !onImage(ys, image.height, yStep)) continue;
      const score = stoneCenterScore(image, xs, ys);
      if (score > bestScore) {
        bestScore = score;
        best = { size: grid.size, xs, ys };
      }
    }
  }
  if (bestScore < current + 12 || bestScore < current * 1.2) return grid;
  if (!balancedMargins(best, image.width, image.height, xStep, yStep)) return grid;
  return best;
}

function halfCellMargins(
  grid: LocatedGrid,
  width: number,
  height: number,
  xStep: number,
  yStep: number
): boolean {
  const margins = [
    grid.xs[0] / xStep,
    (width - 1 - grid.xs[grid.xs.length - 1]) / xStep,
    grid.ys[0] / yStep,
    (height - 1 - grid.ys[grid.ys.length - 1]) / yStep
  ];
  return Math.min(...margins) < 0.3 && Math.max(...margins) > 0.9;
}

function balancedMargins(
  grid: LocatedGrid,
  width: number,
  height: number,
  xStep: number,
  yStep: number
): boolean {
  const margins = [
    grid.xs[0] / xStep,
    (width - 1 - grid.xs[grid.xs.length - 1]) / xStep,
    grid.ys[0] / yStep,
    (height - 1 - grid.ys[grid.ys.length - 1]) / yStep
  ];
  return margins.every((margin) => margin >= 0.3 && margin <= 1.0);
}

function sparsePhaseScore(
  image: ImageData,
  xs: number[],
  ys: number[]
): { clear: number; stones: number } {
  const spacing = Math.min(step(xs, image.width), step(ys, image.height));
  let clear = 0;
  let stones = 0;
  for (const y of ys) {
    for (const x of xs) {
      const sample = sampleIntersection(image, { x, y }, spacing);
      const magnitude = Math.abs(sample.contrast);
      if (magnitude < 10) clear += 1;
      else if (magnitude > 22 && sample.uniform !== false) {
        clear += 1;
        stones += 1;
      }
    }
  }
  return { clear, stones };
}

// An even comb can sit on every line but the first, then drift as the spacing
// grows toward the far edge of a curved sheet. The printed lines are the smooth
// run of ridges that still overlaps that comb and picks up the line it missed.
function ridgeRun(scores: Float64Array, positions: number[]): number[] | null {
  const spacing =
    positions.length > 1
      ? (positions[positions.length - 1] - positions[0]) / (positions.length - 1)
      : 0;
  if (!(spacing > 8)) return null;
  const peaks = spacedPeaks(thinPeaks(scores), spacing * 0.55);
  if (peaks.length < positions.length) return null;
  const strongest = Math.max(...peaks.map((peak) => peak.score));
  const usable = peaks.filter((peak) => peak.score >= strongest * 0.22);
  const missed = usable.filter((peak) =>
    positions.every((position) => Math.abs(position - peak.at) > spacing * 0.3)
  );
  if (missed.length === 0) return null;

  let best: { at: number[]; error: number; support: number } | null = null;
  for (let start = 0; start <= usable.length - positions.length; start += 1) {
    const window = usable.slice(start, start + positions.length);
    const at = window.map((peak) => peak.at);
    if (!smoothGaps(at)) continue;
    if (!missed.some((peak) => window.includes(peak))) continue;
    let error = 0;
    for (let index = 0; index < positions.length; index += 1) {
      error += Math.abs(at[index] - positions[index]);
    }
    if (error / positions.length > spacing * 0.9) continue;
    const support = window.reduce((total, peak) => total + peak.score, 0);
    if (!best || support > best.support) best = { at, error, support };
  }
  if (!best) return null;
  const current = positions.reduce((total, position) => {
    let nearest = 0;
    for (const peak of usable) {
      if (Math.abs(peak.at - position) <= spacing * 0.45) nearest = Math.max(nearest, peak.score);
    }
    return total + nearest;
  }, 0);
  return best.support > current * 1.02 ? best.at : null;
}

function spacedPeaks(scores: Float64Array, minGap: number): { at: number; score: number }[] {
  const peaks: { at: number; score: number }[] = [];
  for (let index = 1; index < scores.length - 1; index += 1) {
    if (scores[index] < scores[index - 1] || scores[index] < scores[index + 1]) continue;
    if (scores[index] <= 0) continue;
    const previous = peaks[peaks.length - 1];
    if (previous && index - previous.at < minGap) {
      if (scores[index] > previous.score)
        peaks[peaks.length - 1] = { at: index, score: scores[index] };
      continue;
    }
    peaks.push({ at: index, score: scores[index] });
  }
  return peaks;
}

function smoothGaps(positions: number[]): boolean {
  const gaps = positions.slice(1).map((position, index) => position - positions[index]);
  const ordered = gaps.slice().sort((left, right) => left - right);
  const middle = ordered[Math.floor(ordered.length / 2)];
  if (!(middle > 8)) return false;
  if (gaps.some((gap) => gap < middle * 0.72 || gap > middle * 1.4)) return false;
  for (let index = 1; index < gaps.length; index += 1) {
    if (Math.abs(gaps[index] - gaps[index - 1]) > middle * 0.28) return false;
  }
  return true;
}

function marginGrid(image: ImageData, located: LocatedGrid): LocatedGrid | null {
  const xStep = located.xs[1] - located.xs[0];
  const yStep = located.ys[1] - located.ys[0];
  if (Math.abs(xStep - yStep) / Math.max(xStep, yStep) < 0.02) return null;
  // Clipping a black stone scores well on raw contrast. A white stone only
  // separates from an empty intersection inside a narrower band, and that is
  // the band the classifier uses.
  const scoreOf = (xs: number[], ys: number[]) => paleStoneScore(image, xs, ys);
  const current = scoreOf(located.xs, located.ys);
  const crowded =
    stoneCenterScore(image, located.xs, located.ys) >= located.xs.length * located.ys.length * 0.5;
  let best = current;
  let chosen: LocatedGrid | null = null;
  for (let margin = 0.45; margin <= 1.15; margin += 0.05) {
    const candidate = evenGrid(located.size, image.width, margin);
    const score = scoreOf(candidate.xs, candidate.ys);
    if (score > best) {
      best = score;
      chosen = candidate;
    }
  }
  if (!chosen || !crowded || best < current + 40) return null;
  return chosen;
}

function evenGrid(size: BoardSize, side: number, margin: number): LocatedGrid {
  const spacing = side / (size - 1 + margin * 2);
  const origin = margin * spacing;
  const positions = Array.from({ length: size }, (_, index) => origin + index * spacing);
  return { size, xs: positions, ys: positions };
}

function fitGrid(
  image: ImageData,
  horizontal: Float64Array,
  vertical: Float64Array,
  sampleWindow: number,
  options?: LocateGridOptions
): LocatedGrid | null {
  const spacing = alignedSpacing(horizontal, vertical, options?.sharePeriod === true);
  if (!spacing) return null;
  const { xPeriod, yPeriod, alternateX, alternateY } = spacing;
  const fitted: GridCandidate[] = [];
  const sizes = options?.size ? [options.size] : boardSizes;

  for (const size of sizes) {
    const marginX = (image.width - (size - 1) * xPeriod) / (2 * xPeriod);
    const marginY = (image.height - (size - 1) * yPeriod) / (2 * yPeriod);
    if (marginX < 0.05 || marginX > 10 || marginY < 0.05 || marginY > 10) continue;
    const fittedX = fitLines(horizontal, size, xPeriod, sampleWindow);
    const fittedY = fitLines(vertical, size, yPeriod, sampleWindow);
    if (!fittedX || !fittedY || fittedX.score < 1 || fittedY.score < 1) continue;
    fitted.push({
      size,
      score: (fittedX.score + fittedY.score) / 2,
      margin: (marginX + marginY) / 2,
      xOffset: fittedX.offset,
      yOffset: fittedY.offset
    });
  }

  const best = chooseGrid(image, fitted, xPeriod, yPeriod);
  if (!best) return null;
  return sharperGrid(
    image,
    horizontal,
    vertical,
    sampleWindow,
    best,
    xPeriod,
    yPeriod,
    alternateX,
    alternateY
  );
}

// The smallest strong peak on one axis can be the stones, while the grid period
// is the peak the other axis agrees with. Prefer that shared period, and the
// shorter one when several shared periods are about as strong.
function agreedSpacing(
  horizontal: Float64Array,
  vertical: Float64Array
): {
  xPeriod: number;
  yPeriod: number;
  alternateX: number[];
  alternateY: number[];
} | null {
  const xPeaks = spacingPeaks(horizontal, 0.7);
  const yPeaks = spacingPeaks(vertical, 0.7);
  const pairs: { xPeriod: number; yPeriod: number; quality: number }[] = [];
  for (const xPeak of xPeaks) {
    for (const yPeak of yPeaks) {
      const period = Math.max(xPeak.spacing, yPeak.spacing);
      if (Math.abs(xPeak.spacing - yPeak.spacing) / period > 0.15) continue;
      const quality = Math.min(xPeak.quality, yPeak.quality);
      if (quality < 0.12 || Math.max(xPeak.quality, yPeak.quality) < 0.18) continue;
      pairs.push({ xPeriod: xPeak.spacing, yPeriod: yPeak.spacing, quality });
    }
  }
  if (pairs.length === 0) return null;
  const bestQuality = Math.max(...pairs.map((pair) => pair.quality));
  const chosen = pairs
    .filter((pair) => pair.quality >= bestQuality * 0.7)
    .sort((left, right) => left.xPeriod + left.yPeriod - (right.xPeriod + right.yPeriod))[0];
  // A square board has one spacing. Keeping each axis's own peak lets a stone
  // column pull one side off the lines.
  const period = (chosen.xPeriod + chosen.yPeriod) / 2;
  return { xPeriod: period, yPeriod: period, alternateX: [], alternateY: [] };
}

function alignedSpacing(
  horizontal: Float64Array,
  vertical: Float64Array,
  sharePeriod = false
): {
  xPeriod: number;
  yPeriod: number;
  alternateX: number[];
  alternateY: number[];
} | null {
  if (sharePeriod) {
    const agreed = agreedSpacing(horizontal, vertical);
    if (agreed) return agreed;
  }

  const xSpacing = dominantSpacing(horizontal);
  const ySpacing = dominantSpacing(vertical);
  if (!xSpacing || !ySpacing) return null;
  const strong = Math.max(xSpacing.quality, ySpacing.quality);
  const weak = Math.min(xSpacing.quality, ySpacing.quality);
  // One axis can be fainter when stones cover its lines, as long as the other
  // axis confirms the same period.
  if (strong < 0.18 || weak < 0.12) return null;

  let xPeriod = xSpacing.spacing;
  let yPeriod = ySpacing.spacing;
  let alternateX: number[] = [];
  let alternateY: number[] = [];
  const ratio = xPeriod / yPeriod;
  // One axis can lock onto every other line when stones cover the grid.
  if (ratio > 1.75 && ratio < 2.35) {
    const halves = peaksNear(horizontal, yPeriod);
    if (halves.length > 0) {
      xPeriod = halves[0];
      alternateX = halves.slice(1);
    }
  } else if (ratio < 1 / 1.75 && ratio > 1 / 2.35) {
    const halves = peaksNear(vertical, xPeriod);
    if (halves.length > 0) {
      yPeriod = halves[0];
      alternateY = halves.slice(1);
    }
  }

  if (Math.abs(xPeriod - yPeriod) / Math.max(xPeriod, yPeriod) > 0.15) return null;
  return { xPeriod, yPeriod, alternateX, alternateY };
}

// A doubled-period side lobe can sit a few pixels off the real spacing and
// still win the autocorrelation. The real spacing is the one whose intersections
// land on stones instead of the gaps between them.
function sharperGrid(
  image: ImageData,
  horizontal: Float64Array,
  vertical: Float64Array,
  sampleWindow: number,
  best: GridCandidate,
  xPeriod: number,
  yPeriod: number,
  alternateX: number[],
  alternateY: number[]
): LocatedGrid {
  let xs = refineLines(horizontal, best.xOffset, best.size, xPeriod);
  let ys = refineLines(vertical, best.yOffset, best.size, yPeriod);
  let contrast = meanContrast(image, xs, ys);
  const consider = (axis: 'x' | 'y', periods: number[]) => {
    for (const period of periods) {
      const scores = axis === 'x' ? horizontal : vertical;
      const fitted = fitLines(scores, best.size, period, sampleWindow);
      if (!fitted || fitted.score < 1) continue;
      const refined = refineLines(scores, fitted.offset, best.size, period);
      const even = Array.from({ length: best.size }, (_, index) => fitted.offset + index * period);
      const evenXs = axis === 'x' ? even : xs;
      const evenYs = axis === 'y' ? even : ys;
      const refinedXs = axis === 'x' ? refined : xs;
      const refinedYs = axis === 'y' ? refined : ys;
      const evenContrast = meanContrast(image, evenXs, evenYs);
      const refinedContrast = meanContrast(image, refinedXs, refinedYs);
      // Refinement walks toward the strongest nearby ridge, which on a crowded
      // board is often a stone edge rather than the line. Keep the even comb
      // unless that walk actually lands on stronger stones.
      const useRefined = refinedContrast > evenContrast + 1;
      let nextXs = useRefined ? refinedXs : evenXs;
      let nextYs = useRefined ? refinedYs : evenYs;
      const nudged = nudgePhase(image, nextXs, nextYs, axis);
      nextXs = nudged.xs;
      nextYs = nudged.ys;
      const next = meanContrast(image, nextXs, nextYs);
      if (next > contrast + 3 && next > contrast * 1.12) {
        contrast = next;
        xs = nextXs;
        ys = nextYs;
      }
    }
  };
  consider('x', alternateX);
  consider('y', alternateY);
  return { size: best.size, xs, ys };
}

// Ridge fits sit a few pixels off stone centers, and on this beige board that
// is enough to drop a white under the empty threshold. Slide the whole grid
// by a fraction of a spacing and keep the slide that puts more intersections
// on stone centers.
function nudgePhase(
  image: ImageData,
  xs: number[],
  ys: number[],
  axis: 'x' | 'y'
): { xs: number[]; ys: number[] } {
  const scoreOf = (nextXs: number[], nextYs: number[]) => stoneCenterScore(image, nextXs, nextYs);
  const original = scoreOf(xs, ys);
  let bestXs = xs;
  let bestYs = ys;
  let best = original;
  for (let shift = -6; shift <= 6; shift += 0.5) {
    if (shift === 0) continue;
    const shifted = (axis === 'x' ? xs : ys).map((position) => position + shift);
    const nextXs = axis === 'x' ? shifted : xs;
    const nextYs = axis === 'y' ? shifted : ys;
    const score = scoreOf(nextXs, nextYs);
    if (score > best) {
      best = score;
      bestXs = nextXs;
      bestYs = nextYs;
    }
  }
  if (best < original + 4) return { xs, ys };
  return { xs: bestXs, ys: bestYs };
}

function paleStoneScore(image: ImageData, xs: number[], ys: number[]): number {
  const spacing = Math.min(step(xs, image.width), step(ys, image.height));
  let total = 0;
  for (const y of ys) {
    for (const x of xs) {
      const contrast = sampleIntersection(image, { x, y }, spacing).contrast;
      if (contrast > 8 && contrast < 45) total += contrast;
    }
  }
  return total;
}

function stoneCenterScore(image: ImageData, xs: number[], ys: number[]): number {
  const spacing = Math.min(step(xs, image.width), step(ys, image.height));
  let moderate = 0;
  let strong = 0;
  for (const y of ys) {
    for (const x of xs) {
      const magnitude = Math.abs(diskContrast(image, x, y, spacing));
      if (magnitude >= 12) moderate += 1;
      if (magnitude >= 40) strong += 1;
    }
  }
  return moderate + strong;
}

function diskContrast(image: ImageData, x: number, y: number, spacing: number): number {
  const radius = spacing * 0.26;
  const stride = Math.max(2, Math.round(radius / 3));
  const lights: number[] = [];
  for (let dy = -radius; dy <= radius; dy += stride) {
    for (let dx = -radius; dx <= radius; dx += stride) {
      if (dx * dx + dy * dy > radius * radius) continue;
      lights.push(lightnessAt(image, x + dx, y + dy));
    }
  }
  const pocket = (spacing * 0.62) / Math.SQRT2;
  let surround = 0;
  for (const horizontal of [-1, 1]) {
    for (const vertical of [-1, 1]) {
      surround += lightnessAt(image, x + horizontal * pocket, y + vertical * pocket);
    }
  }
  return median(lights) - surround / 4;
}

function lightnessAt(image: ImageData, x: number, y: number): number {
  const clampedX = Math.max(0, Math.min(image.width - 1, Math.round(x)));
  const clampedY = Math.max(0, Math.min(image.height - 1, Math.round(y)));
  const { red, green, blue } = rgbAt(image, clampedX, clampedY);
  return rgbLightness(red, green, blue);
}

function meanContrast(image: ImageData, xs: number[], ys: number[]): number {
  const spacing = Math.min(step(xs, image.width), step(ys, image.height));
  let total = 0;
  for (const y of ys) {
    for (const x of xs) {
      total += Math.abs(sampleIntersection(image, { x, y }, spacing).contrast);
    }
  }
  return total / (xs.length * ys.length);
}

function step(positions: number[], fallback: number): number {
  if (positions.length < 2) return fallback;
  return Math.abs(positions[1] - positions[0]);
}

function chooseGrid(
  image: ImageData,
  fitted: GridCandidate[],
  xPeriod: number,
  yPeriod: number
): GridCandidate | undefined {
  const placed = fitted.map((candidate) => ({
    ...candidate,
    xs: Array.from({ length: candidate.size }, (_, index) => candidate.xOffset + index * xPeriod),
    ys: Array.from({ length: candidate.size }, (_, index) => candidate.yOffset + index * yPeriod)
  }));
  // A card border one spacing outside a 9×9 grid lets a 13-line comb reach the
  // photo edge and outscore the real lines. That comb is not a bigger board:
  // its extra intersections sit on the border, not on stones.
  const supported = placed.filter(
    (candidate) =>
      !placed.some(
        (smaller) =>
          smaller.size < candidate.size &&
          stoneCenterScore(image, smaller.xs, smaller.ys) >= 8 &&
          strongStonesOutside(image, candidate.xs, candidate.ys, smaller.xs, smaller.ys) < 2
      )
  );
  const pool = supported.length > 0 ? supported : placed;
  const bestScore = Math.max(0, ...pool.map((candidate) => candidate.score));
  const fullFrame = pool.filter(
    (candidate) => candidate.margin <= 2 && candidate.score >= bestScore * 0.4
  );
  const contenders =
    fullFrame.length > 0
      ? fullFrame
      : pool.filter((candidate) => candidate.score >= bestScore * 0.65);
  return contenders.sort(
    (left, right) => left.margin - right.margin || right.score - left.score
  )[0];
}

function strongStonesOutside(
  image: ImageData,
  xs: number[],
  ys: number[],
  innerXs: number[],
  innerYs: number[]
): number {
  const spacing = Math.min(step(xs, image.width), step(ys, image.height));
  const padX = Math.abs(xs[1] - xs[0]) * 0.45;
  const padY = Math.abs(ys[1] - ys[0]) * 0.45;
  let strong = 0;
  for (const y of ys) {
    for (const x of xs) {
      const inside =
        x >= innerXs[0] - padX &&
        x <= innerXs[innerXs.length - 1] + padX &&
        y >= innerYs[0] - padY &&
        y <= innerYs[innerYs.length - 1] + padY;
      if (inside) continue;
      if (Math.abs(diskContrast(image, x, y, spacing)) >= 40) strong += 1;
    }
  }
  return strong;
}
