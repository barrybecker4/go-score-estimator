import type { CV, Mat } from '@techstark/opencv-js';
import {
  isSelfIntersecting,
  orderCorners,
  selectCorners,
  type ImagePoint,
  type QuadCandidate,
  type Quadrilateral
} from './geometry';
import { readPointPairs, usingMats } from './opencv';

export function detectBoardCorners(
  cv: CV,
  image: ImageData
): { corners: Quadrilateral; confident: boolean } {
  return usingMats((track) => {
    const source = track(cv.matFromImageData(image));
    const wood = woodBoardCorners(cv, source, image.width, image.height);
    if (wood) return { corners: wood, confident: true };

    const gray = track(new cv.Mat());
    const blurred = track(new cv.Mat());
    const edges = track(new cv.Mat());
    const contours = track(new cv.MatVector());
    const hierarchy = track(new cv.Mat());

    cv.cvtColor(source, gray, cv.COLOR_RGBA2GRAY);
    cv.GaussianBlur(gray, blurred, new cv.Size(5, 5), 0);
    cv.Canny(blurred, edges, 50, 150);
    cv.findContours(edges, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

    const candidates: QuadCandidate[] = [];
    const imageArea = image.width * image.height;

    for (let index = 0; index < contours.size(); index += 1) {
      const contour = contours.get(index);
      const approx = track(new cv.Mat());
      try {
        const perimeter = cv.arcLength(contour, true);
        cv.approxPolyDP(contour, approx, 0.02 * perimeter, true);
        if (approx.rows !== 4 || !cv.isContourConvex(approx)) continue;

        const corners = readPointPairs(approx);
        const ordered = orderCorners(corners);
        candidates.push({
          corners,
          area: Math.abs(cv.contourArea(approx)),
          imageArea,
          convex: true,
          edgeSupport: edgeSupport(edges, ordered)
        });
      } finally {
        contour.delete();
      }
    }

    return selectCorners(candidates, image.width, image.height);
  });
}

function woodBoardCorners(
  cv: CV,
  source: Mat,
  width: number,
  height: number
): Quadrilateral | null {
  return usingMats((track) => {
    const channels = track(new cv.MatVector());
    cv.split(source, channels);
    const red = channels.get(0);
    const green = channels.get(1);
    const blue = channels.get(2);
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
    const board = masks.reduce((combined, mask) => {
      const next = track(new cv.Mat());
      cv.bitwise_and(combined, mask, next);
      return next;
    });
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
    if (!best || bestArea < width * height * 0.12) {
      best?.delete();
      return null;
    }

    try {
      const rect = cv.minAreaRect(best);
      const ratio =
        Math.max(rect.size.width, rect.size.height) / Math.min(rect.size.width, rect.size.height);
      if (!Number.isFinite(ratio) || ratio > 1.45) return null;
      const corners = orderCorners(cv.boxPoints(rect).map((point) => ({ x: point.x, y: point.y })));
      const boundary = readPointPairs(best);
      const snapped = boundary.length >= 4 ? snapToBoundary(corners, boundary) : corners;
      const onWood = extendToBoardEdge(source, snapped, corners);
      const traced = traceBoardEdges(source, corners);
      return traced ? cornersPastOcclusion(onWood, traced, corners) : onWood;
    } finally {
      best.delete();
    }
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

function snapToBoundary(
  corners: Quadrilateral,
  boundary: { x: number; y: number }[]
): Quadrilateral {
  return orderCorners(
    corners.map((corner) => {
      let nearest = boundary[0];
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (const point of boundary) {
        const distance = (point.x - corner.x) ** 2 + (point.y - corner.y) ** 2;
        if (distance < nearestDistance) {
          nearest = point;
          nearestDistance = distance;
        }
      }
      return nearest;
    })
  );
}

function extendToBoardEdge(
  source: Mat,
  snapped: Quadrilateral,
  outer: Quadrilateral
): Quadrilateral {
  return orderCorners(
    snapped.map((corner, index) => {
      const target = outer[index];
      const dx = target.x - corner.x;
      const dy = target.y - corner.y;
      const length = Math.hypot(dx, dy);
      if (length < 1) return corner;
      let best = corner;
      const limit = Math.min(length, 16);
      for (let distance = 0; distance <= limit; distance += 0.5) {
        const x = Math.round(corner.x + (dx * distance) / length);
        const y = Math.round(corner.y + (dy * distance) / length);
        if (x < 0 || y < 0 || x >= source.cols || y >= source.rows) break;
        if (!isShadowedWood(source, x, y)) break;
        best = { x, y };
      }
      return best;
    })
  );
}

function isShadowedWood(source: Mat, x: number, y: number): boolean {
  const pixel = source.ucharPtr(y, x) as number[];
  const red = pixel[0];
  const green = pixel[1];
  const blue = pixel[2];
  return red > 100 && green > 80 && green - blue > -5 && Math.abs(red - green) < 50;
}

type EdgeLine = { a: number; b: number; c: number };

// A stone on a corner hides the wood there, so the contour corner sits on the stone.
// The two board edges are still visible beside the stone; their intersection is the corner.
function traceBoardEdges(source: Mat, outer: Quadrilateral): Quadrilateral | null {
  const center = {
    x: outer.reduce((sum, point) => sum + point.x, 0) / outer.length,
    y: outer.reduce((sum, point) => sum + point.y, 0) / outer.length
  };
  const lines: EdgeLine[] = [];
  for (let index = 0; index < outer.length; index += 1) {
    const line = fitBoardEdge(source, outer[index], outer[(index + 1) % outer.length], center);
    if (!line) return null;
    lines.push(line);
  }

  const traced = outer.map((_, index) => {
    const previous = lines[(index + 3) % lines.length];
    const next = lines[index];
    return intersectLines(previous, next);
  });
  if (traced.some((point) => point === null)) return null;
  return traced as Quadrilateral;
}

function cornersPastOcclusion(
  onWood: Quadrilateral,
  traced: Quadrilateral,
  outer: Quadrilateral
): Quadrilateral {
  const center = {
    x: outer.reduce((sum, point) => sum + point.x, 0) / outer.length,
    y: outer.reduce((sum, point) => sum + point.y, 0) / outer.length
  };
  const chosen = onWood.map((corner, index) => {
    const tracedCorner = traced[index];
    const pulledIn = Math.hypot(tracedCorner.x - corner.x, tracedCorner.y - corner.y);
    const nearOuter = Math.hypot(tracedCorner.x - outer[index].x, tracedCorner.y - outer[index].y);
    if (pulledIn <= 12 || nearOuter >= 40) return corner;
    return stepToward(tracedCorner, center, 3);
  }) as Quadrilateral;
  return isSelfIntersecting(chosen) ? onWood : chosen;
}

function fitBoardEdge(
  source: Mat,
  start: ImagePoint,
  end: ImagePoint,
  center: ImagePoint
): EdgeLine | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length < 8) return null;
  let normalX = -dy / length;
  let normalY = dx / length;
  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;
  if (normalX * (midX - center.x) + normalY * (midY - center.y) < 0) {
    normalX = -normalX;
    normalY = -normalY;
  }

  const inward = Math.max(24, length * 0.12);
  const outward = 12;
  const samples: ImagePoint[] = [];
  for (let step = 0; step < 48; step += 1) {
    const t = 0.08 + (0.84 * step) / 47;
    const originX = start.x + dx * t - normalX * inward;
    const originY = start.y + dy * t - normalY * inward;
    let edge: ImagePoint | null = null;
    const limit = (inward + outward) / 0.5;
    for (let sample = 0; sample <= limit; sample += 1) {
      const x = Math.round(originX + normalX * sample * 0.5);
      const y = Math.round(originY + normalY * sample * 0.5);
      if (x < 0 || y < 0 || x >= source.cols || y >= source.rows) break;
      if (isYellowWood(source, x, y)) edge = { x, y };
    }
    if (edge) samples.push(edge);
  }
  if (samples.length < 8) return null;

  const alongX = Math.abs(dx) >= Math.abs(dy);
  const fit = robustFit(
    samples.map((point) => (alongX ? point.x : point.y)),
    samples.map((point) => (alongX ? point.y : point.x))
  );
  if (!fit) return null;
  return alongX
    ? { a: fit.slope, b: -1, c: -fit.intercept }
    : { a: 1, b: -fit.slope, c: fit.intercept };
}

function isYellowWood(source: Mat, x: number, y: number): boolean {
  const pixel = source.ucharPtr(y, x) as number[];
  const red = pixel[0];
  const green = pixel[1];
  const blue = pixel[2];
  return red > 120 && green > 105 && green - blue > 18 && Math.abs(red - green) < 55 && blue < 190;
}

function robustFit(
  independent: number[],
  dependent: number[]
): { slope: number; intercept: number } | null {
  const random = randomGenerator(0x5eed);
  let bestSlope = 0;
  let bestIntercept = 0;
  let bestCount = 0;
  const count = independent.length;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const first = Math.floor(random() * count);
    let second = Math.floor(random() * count);
    if (second === first) second = (second + 1) % count;
    const span = independent[second] - independent[first];
    if (Math.abs(span) < 1e-3) continue;
    const slope = (dependent[second] - dependent[first]) / span;
    const intercept = dependent[first] - slope * independent[first];
    let inliers = 0;
    for (let index = 0; index < count; index += 1) {
      if (Math.abs(dependent[index] - (slope * independent[index] + intercept)) < 2.5) inliers += 1;
    }
    if (inliers > bestCount) {
      bestCount = inliers;
      bestSlope = slope;
      bestIntercept = intercept;
    }
  }
  if (bestCount < Math.max(6, count * 0.4)) return null;

  const usedIndependent: number[] = [];
  const usedDependent: number[] = [];
  for (let index = 0; index < count; index += 1) {
    if (Math.abs(dependent[index] - (bestSlope * independent[index] + bestIntercept)) < 2.5) {
      usedIndependent.push(independent[index]);
      usedDependent.push(dependent[index]);
    }
  }
  return leastSquares(usedIndependent, usedDependent);
}

function leastSquares(
  independent: number[],
  dependent: number[]
): { slope: number; intercept: number } | null {
  const count = independent.length;
  if (count < 2) return null;
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumXY = 0;
  for (let index = 0; index < count; index += 1) {
    sumX += independent[index];
    sumY += dependent[index];
    sumXX += independent[index] * independent[index];
    sumXY += independent[index] * dependent[index];
  }
  const denominator = count * sumXX - sumX * sumX;
  if (Math.abs(denominator) < 1e-3) return null;
  const slope = (count * sumXY - sumX * sumY) / denominator;
  return { slope, intercept: (sumY - slope * sumX) / count };
}

function intersectLines(first: EdgeLine, second: EdgeLine): ImagePoint | null {
  const determinant = first.a * second.b - second.a * first.b;
  if (Math.abs(determinant) < 1e-6) return null;
  return {
    x: (first.c * second.b - second.c * first.b) / determinant,
    y: (first.a * second.c - second.a * first.c) / determinant
  };
}

function stepToward(point: ImagePoint, target: ImagePoint, distance: number): ImagePoint {
  const dx = target.x - point.x;
  const dy = target.y - point.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return point;
  const step = Math.min(distance, length);
  return { x: point.x + (dx * step) / length, y: point.y + (dy * step) / length };
}

function randomGenerator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}

function oddKernel(size: number): number {
  const rounded = Math.max(9, Math.round(size));
  return rounded % 2 === 0 ? rounded + 1 : rounded;
}

function edgeSupport(edges: Mat, corners: Quadrilateral): number {
  let hits = 0;
  let samples = 0;

  for (let index = 0; index < corners.length; index += 1) {
    const start = corners[index];
    const end = corners[(index + 1) % corners.length];
    for (let step = 0; step <= 20; step += 1) {
      const x = Math.round(start.x + ((end.x - start.x) * step) / 20);
      const y = Math.round(start.y + ((end.y - start.y) * step) / 20);
      samples += 1;
      if (hasNearbyEdge(edges, x, y)) hits += 1;
    }
  }

  return samples === 0 ? 0 : hits / samples;
}

function hasNearbyEdge(edges: Mat, x: number, y: number): boolean {
  for (let offsetY = -2; offsetY <= 2; offsetY += 1) {
    for (let offsetX = -2; offsetX <= 2; offsetX += 1) {
      const sampleX = x + offsetX;
      const sampleY = y + offsetY;
      if (sampleX < 0 || sampleY < 0 || sampleX >= edges.cols || sampleY >= edges.rows) continue;
      if (edges.ucharAt(sampleY, sampleX) > 0) return true;
    }
  }
  return false;
}

export function cornerDistance(actual: ImagePoint, expected: ImagePoint): number {
  return Math.hypot(actual.x - expected.x, actual.y - expected.y);
}
