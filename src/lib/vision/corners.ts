import type { CV, Mat } from '@techstark/opencv-js';
import {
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

    const masks = [
      thresholdMask(cv, track, red, 109, false),
      thresholdMask(cv, track, red, 220, true),
      thresholdMask(cv, track, green, 99, false),
      thresholdMask(cv, track, green, 210, true),
      thresholdMask(cv, track, blue, 59, false),
      thresholdMask(cv, track, blue, 180, true),
      thresholdMask(cv, track, warm, 24, false),
      thresholdMask(cv, track, difference, 40, true)
    ];
    const board = masks.reduce((combined, mask) => {
      const next = track(new cv.Mat());
      cv.bitwise_and(combined, mask, next);
      return next;
    });
    if (cv.countNonZero(board) < width * height * 0.05) return null;

    const kernelSize = oddKernel(Math.min(width, height) * 0.08);
    const kernel = track(
      cv.getStructuringElement(cv.MORPH_RECT, new cv.Size(kernelSize, kernelSize))
    );
    const closed = track(new cv.Mat());
    cv.morphologyEx(board, closed, cv.MORPH_CLOSE, kernel);
    const contours = track(new cv.MatVector());
    const hierarchy = track(new cv.Mat());
    cv.findContours(closed, contours, hierarchy, cv.RETR_EXTERNAL, cv.CHAIN_APPROX_SIMPLE);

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
      return expandFromCenter(corners, 0.08);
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

function oddKernel(size: number): number {
  const rounded = Math.max(9, Math.round(size));
  return rounded % 2 === 0 ? rounded + 1 : rounded;
}

function expandFromCenter(corners: Quadrilateral, factor: number): Quadrilateral {
  const center = {
    x: corners.reduce((sum, point) => sum + point.x, 0) / corners.length,
    y: corners.reduce((sum, point) => sum + point.y, 0) / corners.length
  };
  const scale = 1 + factor;
  return orderCorners(
    corners.map((point) => ({
      x: center.x + (point.x - center.x) * scale,
      y: center.y + (point.y - center.y) * scale
    }))
  );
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
