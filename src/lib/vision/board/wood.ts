import type { CV, Mat } from '@techstark/opencv-js';
import { orderCorners, type Quadrilateral } from '../geometry/quad';
import { readPointPairs, usingMats } from '../opencv';
import { cornersPastOcclusion, extendToBoardEdge, snapToBoundary, traceBoardEdges } from './edges';

export function woodBoardCorners(
  cv: CV,
  source: Mat,
  width: number,
  height: number
): Quadrilateral | null {
  return usingMats((track) => {
    const board = woodMask(cv, track, source);
    if (cv.countNonZero(board) < width * height * 0.05) return null;

    const kernelSize = oddKernel(Math.min(width, height) * 0.04);
    const kernel = track(
      cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(kernelSize, kernelSize))
    );
    const closed = track(new cv.Mat());
    cv.morphologyEx(board, closed, cv.MORPH_CLOSE, kernel);
    const contours = track(new cv.MatVector());
    const hierarchy = track(new cv.Mat());
    cv.findContours(closed, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_NONE);

    const best = largestContour(cv, contours);
    if (!best || cv.contourArea(best) < width * height * 0.12) {
      best?.delete();
      return null;
    }

    try {
      return quadFromRect(cv, source, best);
    } finally {
      best.delete();
    }
  });
}

function woodMask(
  cv: CV,
  track: <TMat extends { delete(): void }>(value: TMat) => TMat,
  source: Mat
): Mat {
  const channels = track(new cv.MatVector());
  cv.split(source, channels);
  const red = track(channels.get(0));
  const green = track(channels.get(1));
  const blue = track(channels.get(2));
  const warm = track(new cv.Mat());
  const difference = track(new cv.Mat());
  cv.subtract(red, blue, warm);
  cv.absdiff(red, green, difference);
  const yellow = track(new cv.Mat());
  cv.subtract(green, blue, yellow);

  const masks = [
    thresholdMask(cv, track, red, 109, false),
    thresholdMask(cv, track, red, 220, true),
    thresholdMask(cv, track, green, 99, false),
    thresholdMask(cv, track, green, 210, true),
    thresholdMask(cv, track, blue, 59, false),
    thresholdMask(cv, track, blue, 180, true),
    thresholdMask(cv, track, warm, 24, false),
    thresholdMask(cv, track, difference, 40, true),
    thresholdMask(cv, track, yellow, 28, false)
  ];
  return masks.reduce((combined, mask) => {
    const next = track(new cv.Mat());
    cv.bitwise_and(combined, mask, next);
    return next;
  });
}

function largestContour(cv: CV, contours: { size(): number; get(index: number): Mat }): Mat | null {
  let best: Mat | null = null;
  let bestArea = 0;
  for (let index = 0; index < contours.size(); index += 1) {
    const contour = contours.get(index);
    const area = cv.contourArea(contour);
    if (area > bestArea) {
      best?.delete();
      best = contour;
      bestArea = area;
    } else {
      contour.delete();
    }
  }
  return best;
}

function quadFromRect(cv: CV, source: Mat, contour: Mat): Quadrilateral | null {
  const rect = cv.minAreaRect(contour);
  const ratio =
    Math.max(rect.size.width, rect.size.height) / Math.min(rect.size.width, rect.size.height);
  if (!Number.isFinite(ratio) || ratio > 1.45) return null;
  const corners = orderCorners(cv.boxPoints(rect).map((point) => ({ x: point.x, y: point.y })));
  const boundary = readPointPairs(contour);
  const snapped = boundary.length >= 4 ? snapToBoundary(corners, boundary) : corners;
  const onWood = extendToBoardEdge(source, snapped, corners);
  const traced = traceBoardEdges(source, corners);
  const fitted = traced ? cornersPastOcclusion(onWood, traced, corners) : onWood;
  return orderCorners(fitted);
}

function thresholdMask(
  cv: CV,
  track: <TMat extends { delete(): void }>(value: TMat) => TMat,
  source: Mat,
  thresh: number,
  inverse: boolean
): Mat {
  const mask = track(new cv.Mat());
  cv.threshold(source, mask, thresh, 255, inverse ? cv.THRESH_BINARY_INV : cv.THRESH_BINARY);
  return mask;
}

function oddKernel(size: number): number {
  const rounded = Math.max(9, Math.round(size));
  return rounded % 2 === 0 ? rounded + 1 : rounded;
}
