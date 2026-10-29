import type { Quadrilateral } from '../geometry/quad';
import { locateGrid } from '../grid/locate';
import { cornersForBoard, gridRegionFromCorners } from '../grid/outline';

export type DetectedCorners = { corners: Quadrilateral; confident: boolean };

export function alignPhoto(
  image: ImageData,
  detected: DetectedCorners
): { corners: Quadrilateral; found: boolean } {
  const framed = detected.confident && !fillsFrame(detected.corners, image.width, image.height);
  const region = framed ? gridRegionFromCorners(detected.corners) : undefined;
  const grid = locateGrid(image, region);
  const corners =
    cornersForBoard(grid, detected.confident ? detected.corners : null) ?? detected.corners;
  return { corners, found: Boolean(detected.confident || grid) };
}

function fillsFrame(corners: Quadrilateral, width: number, height: number): boolean {
  const left = Math.min(...corners.map((point) => point.x));
  const right = Math.max(...corners.map((point) => point.x));
  const top = Math.min(...corners.map((point) => point.y));
  const bottom = Math.max(...corners.map((point) => point.y));
  if (width <= 0 || height <= 0) return false;
  return ((right - left) * (bottom - top)) / (width * height) >= 0.9;
}
