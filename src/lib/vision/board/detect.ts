import type { CV, Mat } from '@techstark/opencv-js';
import {
  orderCorners,
  selectCorners,
  type QuadCandidate,
  type Quadrilateral
} from '../geometry/quad';
import { readPointPairs, usingMats } from '../opencv';
import { woodBoardCorners } from './wood';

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
