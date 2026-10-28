import type { BoardSize } from '#lib/go/types';
import { dominantSpacing, fitLines, refineLines } from './lines';
import { ridgeScores, smooth } from './ridges';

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
  const fitted: GridCandidate[] = [];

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

  const best = chooseGrid(fitted);
  if (!best) return null;
  return {
    size: best.size,
    xs: refineLines(horizontal, best.xOffset, best.size, xPeriod),
    ys: refineLines(vertical, best.yOffset, best.size, yPeriod)
  };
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
