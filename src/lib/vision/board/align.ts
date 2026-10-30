import type { Quadrilateral } from '../geometry/quad';
import { locateGrid, type LocatedGrid } from '../grid/locate';
import { orientedCorners } from '../grid/orient';
import { cornersForBoard, gridRegionFromCorners } from '../grid/outline';
import { ridgeScores, smooth, thinPeaks } from '../grid/ridges';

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
  const corners = coverOuterLine(image, cornersForBoard(grid, wood) ?? detected.corners, grid);
  return { corners, found: Boolean(detected.confident || grid) };
}

// The lattice can lock onto the second printed line. The real outer line then
// falls just outside the quad and the warp clips a whole row or column.
function coverOuterLine(
  image: ImageData,
  corners: Quadrilateral,
  grid: LocatedGrid | null
): Quadrilateral {
  if (!grid || grid.xs.length < 2 || grid.ys.length < 2) return corners;
  const spacing = (grid.xs[1] - grid.xs[0] + (grid.ys[1] - grid.ys[0])) / 2;
  if (!(spacing > 8)) return corners;
  const left = Math.min(...corners.map((point) => point.x));
  const right = Math.max(...corners.map((point) => point.x));
  const top = Math.min(...corners.map((point) => point.y));
  const bottom = Math.max(...corners.map((point) => point.y));
  const aligned = corners.every(
    (point) =>
      (Math.abs(point.x - left) < spacing * 0.35 || Math.abs(point.x - right) < spacing * 0.35) &&
      (Math.abs(point.y - top) < spacing * 0.35 || Math.abs(point.y - bottom) < spacing * 0.35)
  );
  if (!aligned) return corners;

  const vertical = thinPeaks(smooth(ridgeScores(image, 'x')));
  const horizontal = thinPeaks(smooth(ridgeScores(image, 'y')));
  const shift = {
    left: outwardShift(vertical, grid.xs[0], spacing, -1, left),
    right: outwardShift(vertical, grid.xs[grid.xs.length - 1], spacing, 1, right),
    top: outwardShift(horizontal, grid.ys[0], spacing, -1, top),
    bottom: outwardShift(horizontal, grid.ys[grid.ys.length - 1], spacing, 1, bottom)
  };
  if (shift.left === 0 && shift.right === 0 && shift.top === 0 && shift.bottom === 0) {
    return corners;
  }
  const clamp = (value: number, limit: number) => Math.max(0, Math.min(limit - 1, value));
  return corners.map((point) => ({
    x: clamp(
      Math.abs(point.x - left) < spacing * 0.35 ? point.x - shift.left : point.x + shift.right,
      image.width
    ),
    y: clamp(
      Math.abs(point.y - top) < spacing * 0.35 ? point.y - shift.top : point.y + shift.bottom,
      image.height
    )
  })) as Quadrilateral;
}

function outwardShift(
  scores: Float64Array,
  outer: number,
  spacing: number,
  direction: -1 | 1,
  edge: number
): number {
  const target = outer + direction * spacing;
  let best = -1;
  let bestScore = 0;
  const reach = spacing * 0.35;
  for (
    let index = Math.max(1, Math.round(target - reach));
    index <= Math.min(scores.length - 2, Math.round(target + reach));
    index += 1
  ) {
    if (scores[index] < scores[index - 1] || scores[index] < scores[index + 1]) continue;
    if (scores[index] > bestScore) {
      best = index;
      bestScore = scores[index];
    }
  }
  const outerScore = scores[Math.max(0, Math.min(scores.length - 1, Math.round(outer)))] ?? 0;
  // A missed grid line is as strong as the line already in the comb. When that
  // line does not show up in the projection, only a weak peak a full spacing
  // outside is the leaning line; a brighter ridge there is the frame.
  const strong = bestScore >= 200 && outerScore >= 20 && bestScore >= outerScore * 0.7;
  const missedLean = outerScore < 20 && bestScore >= 40 && bestScore < 100;
  if (best < 0 || (!strong && !missedLean)) return 0;
  const moved = best + direction * spacing * 0.55;
  const delta = direction < 0 ? edge - moved : moved - edge;
  if (delta <= spacing * 0.15) return 0;
  if (missedLean && delta < spacing * 0.6) return 0;
  return delta;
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
