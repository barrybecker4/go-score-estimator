import { mapFromSquare } from '../geometry/homography';
import type { Quadrilateral } from '../geometry/quad';
import { latticeCorners } from '../grid/lattice';
import { locateGrid, type LocatedGrid } from '../grid/locate';
import { orientedCorners } from '../grid/orient';
import { cornersForBoard, gridOutline, gridRegionFromCorners } from '../grid/outline';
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
  const wood = detected.confident && !stuck ? detected.corners : null;
  const baseline =
    grid || wood
      ? coverOuterLine(image, cornersForBoard(grid, wood) ?? detected.corners, grid)
      : null;

  // No axis-aligned lattice: tilted board or wood that blends into the table.
  // A confident wood quad can still be right; only replace it when the
  // projective lattice scores clearly better after a trial warp.
  if (!grid) {
    const lattice = latticeCorners(image);
    const baselineScore = baseline ? outlineScore(image, baseline) : 0;
    const latticeScore = lattice ? outlineScore(image, lattice) : 0;
    if (lattice && latticeScore > 0 && latticeScore >= Math.max(baselineScore * 1.15, 1)) {
      return { corners: lattice, found: true };
    }
    if (baseline && baselineScore > 0) {
      return { corners: baseline, found: true };
    }
    const oriented = orientedCorners(image);
    if (oriented) return { corners: oriented, found: true };
    if (lattice && latticeScore > 0) return { corners: lattice, found: true };
  }

  const corners = baseline ?? detected.corners;
  return { corners, found: Boolean(detected.confident || grid) };
}

function outlineScore(image: ImageData, corners: Quadrilateral): number {
  try {
    const side = 160;
    const warped = sampleWarp(image, corners, side);
    const found = locateGrid(warped, undefined, { sharePeriod: true }) ?? locateGrid(warped);
    if (!found || found.xs.length < 2 || found.ys.length < 2) return 0;
    const stepX = found.xs[1] - found.xs[0];
    const stepY = found.ys[1] - found.ys[0];
    if (!(stepX > 0) || !(stepY > 0)) return 0;
    const agree = Math.min(stepX, stepY) / Math.max(stepX, stepY);
    if (agree < 0.85) return 0;
    const horizontal = thinPeaks(smooth(ridgeScores(warped, 'x')));
    const vertical = thinPeaks(smooth(ridgeScores(warped, 'y')));
    const support = peakSupport(horizontal, found.xs) + peakSupport(vertical, found.ys);
    const outline = gridOutline(found);
    const spanX = (outline[1].x - outline[0].x) / side;
    const spanY = (outline[3].y - outline[0].y) / side;
    const span = Math.min(spanX, spanY);
    if (span < 0.55) return 0;
    return support * agree * span;
  } catch {
    return 0;
  }
}

function sampleWarp(image: ImageData, corners: Quadrilateral, side: number): ImageData {
  const data = new Uint8ClampedArray(side * side * 4);
  for (let y = 0; y < side; y += 1) {
    for (let x = 0; x < side; x += 1) {
      const source = mapFromSquare(corners, side, { x, y });
      const sx = Math.max(0, Math.min(image.width - 1, Math.round(source.x)));
      const sy = Math.max(0, Math.min(image.height - 1, Math.round(source.y)));
      const from = (sy * image.width + sx) * 4;
      data.set(image.data.subarray(from, from + 4), (y * side + x) * 4);
    }
  }
  if (typeof ImageData !== 'undefined') return new ImageData(data, side, side);
  return { width: side, height: side, data, colorSpace: 'srgb' } as ImageData;
}

function peakSupport(scores: Float64Array, positions: number[]): number {
  let total = 0;
  for (const position of positions) {
    const index = Math.round(position);
    let best = 0;
    for (let offset = -2; offset <= 2; offset += 1) {
      const at = index + offset;
      if (at >= 0 && at < scores.length) best = Math.max(best, scores[at]);
    }
    total += best;
  }
  return total;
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
