import type { Quadrilateral } from '../geometry/quad';
import { locateGrid } from '../grid/locate';
import { cornersForBoard, gridRegionFromCorners } from '../grid/outline';

export type DetectedCorners = { corners: Quadrilateral; confident: boolean };

export function alignPhoto(
  image: ImageData,
  detected: DetectedCorners
): { corners: Quadrilateral; found: boolean } {
  const region = detected.confident ? gridRegionFromCorners(detected.corners) : undefined;
  const grid = locateGrid(image, region);
  const corners =
    cornersForBoard(grid, detected.confident ? detected.corners : null) ?? detected.corners;
  return { corners, found: Boolean(detected.confident || grid) };
}
