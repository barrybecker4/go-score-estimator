import type { CV, Mat } from '@techstark/opencv-js';
import { orderCorners, type Quadrilateral } from '../geometry/quad';
import { readPointPairs, usingMats } from '../opencv';
import { median, rgbToLab, type LabColor } from '../stones/lightness';
import { cornersPastOcclusion, extendToBoardEdge, snapToBoundary, traceBoardEdges } from './edges';

// Pixels farther than this from the center color are the table, not the board.
// A white frame around yellow wood is about 35 L* away, so 30 keeps the board
// and leaves that frame out.
const boardColorDistance = 30;

export function woodBoardCorners(
  cv: CV,
  source: Mat,
  width: number,
  height: number
): Quadrilateral | null {
  return usingMats((track) => {
    const color = centerColor(source);
    // The center color covers paper and plastic. Yellow wood is the fallback
    // when stones fill the center and that mask does not close into a quad.
    return (
      cornersFromMask(
        cv,
        track,
        source,
        boardMask(cv, track, source, color),
        width,
        height,
        color
      ) ?? cornersFromMask(cv, track, source, yellowMask(cv, track, source), width, height, null)
    );
  });
}

function cornersFromMask(
  cv: CV,
  track: <TMat extends { delete(): void }>(value: TMat) => TMat,
  source: Mat,
  board: Mat,
  width: number,
  height: number,
  color: LabColor | null
): Quadrilateral | null {
  const area = width * height;
  if (cv.countNonZero(board) < area * 0.05) return null;
  // The center color reaching the photo edge is the table. A wooden board that
  // really is full-bleed still matches the yellow mask below.
  if (color && borderMatches(source, color)) return null;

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
  if (!best || cv.contourArea(best) < area * 0.12) {
    best?.delete();
    return null;
  }

  try {
    return quadFromRect(cv, source, best, color !== null);
  } finally {
    best.delete();
  }
}

function boardMask(
  cv: CV,
  track: <TMat extends { delete(): void }>(value: TMat) => TMat,
  source: Mat,
  color: LabColor
): Mat {
  const mask = track(cv.Mat.zeros(source.rows, source.cols, cv.CV_8UC1));
  for (let y = 0; y < source.rows; y += 1) {
    for (let x = 0; x < source.cols; x += 1) {
      const pixel = source.ucharPtr(y, x) as number[];
      const lab = rgbToLab(pixel[0], pixel[1], pixel[2]);
      const distance = Math.hypot(lab.l - color.l, lab.a - color.a, lab.b - color.b);
      if (distance <= boardColorDistance) (mask.ucharPtr(y, x) as number[])[0] = 255;
    }
  }
  return mask;
}

function yellowMask(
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

function centerColor(source: Mat): LabColor {
  const samples = centerLabs(source);
  // Black and white stones sit at the ends of L*. The surface is what remains.
  const surface = samples.filter(
    (lab) => lab.l >= 28 && !(lab.l >= 88 && Math.hypot(lab.a, lab.b) < 12)
  );
  const chosen = surface.length >= Math.max(8, samples.length * 0.12) ? surface : samples;
  return {
    l: median(chosen.map((lab) => lab.l)),
    a: median(chosen.map((lab) => lab.a)),
    b: median(chosen.map((lab) => lab.b))
  };
}

function centerLabs(source: Mat): LabColor[] {
  const left = Math.floor(source.cols * 0.35);
  const right = Math.ceil(source.cols * 0.65);
  const top = Math.floor(source.rows * 0.35);
  const bottom = Math.ceil(source.rows * 0.65);
  const samples: LabColor[] = [];
  for (let y = top; y < bottom; y += 2) {
    for (let x = left; x < right; x += 2) {
      const pixel = source.ucharPtr(y, x) as number[];
      samples.push(rgbToLab(pixel[0], pixel[1], pixel[2]));
    }
  }
  return samples;
}

function borderMatches(source: Mat, color: LabColor): boolean {
  const samples: number[] = [];
  const inset = Math.max(1, Math.round(Math.min(source.cols, source.rows) * 0.04));
  const step = Math.max(1, Math.round(Math.min(source.cols, source.rows) / 40));
  const take = (x: number, y: number) => {
    const pixel = source.ucharPtr(y, x) as number[];
    const lab = rgbToLab(pixel[0], pixel[1], pixel[2]);
    samples.push(Math.hypot(lab.l - color.l, lab.a - color.a, lab.b - color.b));
  };
  for (let x = 0; x < source.cols; x += step) {
    take(x, inset);
    take(x, source.rows - 1 - inset);
  }
  for (let y = 0; y < source.rows; y += step) {
    take(inset, y);
    take(source.cols - 1 - inset, y);
  }
  return samples.length > 0 && median(samples) <= boardColorDistance;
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

function quadFromRect(
  cv: CV,
  source: Mat,
  contour: Mat,
  rejectOpen: boolean
): Quadrilateral | null {
  const rect = cv.minAreaRect(contour);
  const rectArea = rect.size.width * rect.size.height;
  // A circle fills about 0.78 of its bounding rect. A wooden outline can be
  // lower than that once stones and shadow break the contour.
  if (rejectOpen && (!(rectArea > 0) || cv.contourArea(contour) / rectArea < 0.85)) return null;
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

function oddKernel(size: number): number {
  const rounded = Math.max(9, Math.round(size));
  return rounded % 2 === 0 ? rounded + 1 : rounded;
}
