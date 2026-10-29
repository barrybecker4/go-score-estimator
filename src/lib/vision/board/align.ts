import type { Quadrilateral } from '../geometry/quad';
import { locateGrid, type LocatedGrid } from '../grid/locate';
import { orientedCorners } from '../grid/orient';
import { cornersForBoard, gridRegionFromCorners } from '../grid/outline';

export type DetectedCorners = { corners: Quadrilateral; confident: boolean };

export function alignPhoto(
  image: ImageData,
  detected: DetectedCorners
): { corners: Quadrilateral; found: boolean } {
  const framed = detected.confident && !fillsFrame(detected.corners, image.width, image.height);
  const seen = locateGrid(image);
  const stuck = stuckToPhotoEdge(detected.corners, seen, image.width, image.height);
  const region = framed && !stuck ? gridRegionFromCorners(detected.corners) : undefined;
  const grid = region ? locateGrid(image, region) : seen;
  // A turned board has no axis-aligned lattice. Straighten from the angle
  // where the lines agree, and warp that outline.
  if (!grid) {
    const oriented = orientedCorners(image);
    if (oriented) return { corners: oriented, found: true };
  }
  const wood = detected.confident && !stuck ? detected.corners : null;
  const corners = cornersForBoard(grid, wood) ?? detected.corners;
  return { corners, found: Boolean(detected.confident || grid) };
}

// A quad glued to the photo edge, with the grid well inside it, is the frame
// or the carpet. The lattice is the board.
function stuckToPhotoEdge(
  corners: Quadrilateral,
  grid: LocatedGrid | null,
  width: number,
  height: number
): boolean {
  if (!grid || grid.xs.length < 2 || grid.ys.length < 2) return false;
  const spacing = (grid.xs[1] - grid.xs[0] + (grid.ys[1] - grid.ys[0])) / 2;
  const slack = 2;
  const edges: [boolean, number][] = [
    [corners.some((point) => point.y <= slack), grid.ys[0]],
    [
      corners.some((point) => point.y >= height - 1 - slack),
      height - 1 - grid.ys[grid.ys.length - 1]
    ],
    [corners.some((point) => point.x <= slack), grid.xs[0]],
    [corners.some((point) => point.x >= width - 1 - slack), width - 1 - grid.xs[grid.xs.length - 1]]
  ];
  return edges.some(([onEdge, inset]) => onEdge && inset > spacing * 2);
}

function fillsFrame(corners: Quadrilateral, width: number, height: number): boolean {
  const left = Math.min(...corners.map((point) => point.x));
  const right = Math.max(...corners.map((point) => point.x));
  const top = Math.min(...corners.map((point) => point.y));
  const bottom = Math.max(...corners.map((point) => point.y));
  if (width <= 0 || height <= 0) return false;
  return ((right - left) * (bottom - top)) / (width * height) >= 0.9;
}
