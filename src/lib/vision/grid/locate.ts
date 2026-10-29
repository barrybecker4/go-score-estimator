import type { BoardSize } from '#lib/go/types';
import { dominantSpacing, fitLines, peakNear, refineLines } from './lines';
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

export function locateGrid(image: ImageData, region?: GridRegion): LocatedGrid | null {
  const horizontal = smooth(ridgeScores(image, 'x', region));
  const vertical = smooth(ridgeScores(image, 'y', region));
  // Exact sampling when the lines are already sharp. A carpet weave has no
  // raw period, and the thin peaks that remain are a pixel or two off the
  // spacing estimate, so those lines are sampled with a little slack.
  return (
    fitGrid(image, horizontal, vertical, 0) ??
    fitGrid(image, thinPeaks(horizontal), thinPeaks(vertical), 0.06)
  );
}

function fitGrid(
  image: ImageData,
  horizontal: Float64Array,
  vertical: Float64Array,
  sampleWindow: number
): LocatedGrid | null {
  const spacing = alignedSpacing(horizontal, vertical);
  if (!spacing) return null;
  const { xPeriod, yPeriod } = spacing;
  const fitted: GridCandidate[] = [];

  for (const size of boardSizes) {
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

  const best = chooseGrid(fitted);
  if (!best) return null;
  return {
    size: best.size,
    xs: refineLines(horizontal, best.xOffset, best.size, xPeriod),
    ys: refineLines(vertical, best.yOffset, best.size, yPeriod)
  };
}

function alignedSpacing(
  horizontal: Float64Array,
  vertical: Float64Array
): { xPeriod: number; yPeriod: number } | null {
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
  const ratio = xPeriod / yPeriod;
  // One axis can lock onto every other line when stones cover the grid.
  if (ratio > 1.75 && ratio < 2.35) {
    const half = peakNear(horizontal, yPeriod);
    if (half) xPeriod = half;
  } else if (ratio < 1 / 1.75 && ratio > 1 / 2.35) {
    const half = peakNear(vertical, xPeriod);
    if (half) yPeriod = half;
  }

  if (Math.abs(xPeriod - yPeriod) / Math.max(xPeriod, yPeriod) > 0.15) return null;
  return { xPeriod, yPeriod };
}

function chooseGrid(fitted: GridCandidate[]): GridCandidate | undefined {
  const bestScore = Math.max(0, ...fitted.map((candidate) => candidate.score));
  const fullFrame = fitted.filter(
    (candidate) => candidate.margin <= 2 && candidate.score >= bestScore * 0.4
  );
  const contenders =
    fullFrame.length > 0
      ? fullFrame
      : fitted.filter((candidate) => candidate.score >= bestScore * 0.65);
  return contenders.sort(
    (left, right) => left.margin - right.margin || right.score - left.score
  )[0];
}
