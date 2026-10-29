import { orderCorners, type ImagePoint, type Quadrilateral } from '../geometry/quad';
import type { GridRegion, LocatedGrid } from './locate';

export function cornersForBoard(
  grid: LocatedGrid | null,
  wood: Quadrilateral | null
): Quadrilateral | null {
  if (!grid) return wood;
  if (!wood || !gridCoveredBy(wood, grid)) return gridOutline(grid);
  if (woodFitsGrid(wood, grid) || gridLiesInsideBoard(wood, grid)) return wood;
  return clampOutline(gridOutline(grid), wood);
}

export function gridOutline(grid: LocatedGrid): Quadrilateral {
  const spacing = (grid.xs[1] - grid.xs[0] + (grid.ys[1] - grid.ys[0])) / 2;
  const margin = spacing * 0.9;
  const left = grid.xs[0] - margin;
  const right = grid.xs[grid.xs.length - 1] + margin;
  const top = grid.ys[0] - margin;
  const bottom = grid.ys[grid.ys.length - 1] + margin;
  return [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom }
  ];
}

export function gridRegionFromCorners(corners: Quadrilateral): GridRegion {
  const box = boundsOf(corners);
  const insetX = (box.right - box.left) * 0.03;
  const insetY = (box.bottom - box.top) * 0.03;
  return {
    left: box.left + insetX,
    top: box.top + insetY,
    right: box.right - insetX,
    bottom: box.bottom - insetY
  };
}

// The bounding box of a skewed quad can look like a rim while the quad itself
// slices through the lattice. A corner of the grid then has to stay near the quad.
function gridCoveredBy(quad: Quadrilateral, grid: LocatedGrid): boolean {
  const spacing = Math.abs(grid.xs[1] - grid.xs[0] + (grid.ys[1] - grid.ys[0])) / 2;
  const corners = [
    { x: grid.xs[0], y: grid.ys[0] },
    { x: grid.xs[grid.xs.length - 1], y: grid.ys[0] },
    { x: grid.xs[grid.xs.length - 1], y: grid.ys[grid.ys.length - 1] },
    { x: grid.xs[0], y: grid.ys[grid.ys.length - 1] }
  ];
  // A tilted board's corners overhang an axis-aligned lattice by about a cell.
  // A quad that cuts through the board leaves a corner nearly two cells outside.
  return corners.every((point) => distanceOutside(quad, point) <= spacing * 1.6);
}

function distanceOutside(quad: Quadrilateral, point: ImagePoint): number {
  if (pointInConvex(quad, point)) return 0;
  let nearest = Infinity;
  for (let index = 0; index < quad.length; index += 1) {
    nearest = Math.min(
      nearest,
      distanceToSegment(point, quad[index], quad[(index + 1) % quad.length])
    );
  }
  return nearest;
}

function pointInConvex(quad: Quadrilateral, point: ImagePoint): boolean {
  let sign = 0;
  for (let index = 0; index < quad.length; index += 1) {
    const turn = cross(quad[index], quad[(index + 1) % quad.length], point);
    if (turn === 0) continue;
    const next = Math.sign(turn);
    if (sign === 0) sign = next;
    else if (next !== sign) return false;
  }
  // Every edge was collinear with the point, so the quad has no area.
  return sign !== 0;
}

function distanceToSegment(point: ImagePoint, start: ImagePoint, end: ImagePoint): number {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = dx * dx + dy * dy;
  const ratio =
    length === 0
      ? 0
      : Math.min(1, Math.max(0, ((point.x - start.x) * dx + (point.y - start.y) * dy) / length));
  const x = start.x + ratio * dx - point.x;
  const y = start.y + ratio * dy - point.y;
  return Math.hypot(x, y);
}

function cross(start: ImagePoint, end: ImagePoint, point: ImagePoint): number {
  return (end.x - start.x) * (point.y - start.y) - (end.y - start.y) * (point.x - start.x);
}

function gridLiesInsideBoard(wood: Quadrilateral, grid: LocatedGrid): boolean {
  const box = boundsOf(wood);
  const spanX = grid.xs[grid.xs.length - 1] - grid.xs[0];
  const spanY = grid.ys[grid.ys.length - 1] - grid.ys[0];
  if (spanX <= 0 || spanY <= 0) return false;
  const scaleX = (box.right - box.left) / spanX;
  const scaleY = (box.bottom - box.top) / spanY;
  // A wooden rim is a little larger than the grid. A quad that also swallows the
  // table around the board is several times that, and should not replace the lines.
  return scaleX >= 1 && scaleX <= 1.8 && scaleY >= 1 && scaleY <= 1.8;
}

function woodFitsGrid(wood: Quadrilateral, grid: LocatedGrid): boolean {
  const box = boundsOf(wood);
  const spacing = (grid.xs[1] - grid.xs[0] + (grid.ys[1] - grid.ys[0])) / 2;
  if (!(spacing > 0)) return false;
  const insets = [
    grid.xs[0] - box.left,
    box.right - grid.xs[grid.xs.length - 1],
    grid.ys[0] - box.top,
    box.bottom - grid.ys[grid.ys.length - 1]
  ];
  const plausible = insets.filter((inset) => inset >= spacing * 0.2 && inset <= spacing * 2).length;
  if (plausible === 4) return true;

  const inside =
    grid.ys.filter((position) => position >= box.top && position <= box.bottom).length +
    grid.xs.filter((position) => position >= box.left && position <= box.right).length;
  const positive = insets.filter((inset) => inset > 0).sort((left, right) => left - right);
  const median = positive[Math.floor((positive.length - 1) / 2)] ?? 0;
  return (
    inside >= (grid.xs.length + grid.ys.length) * 0.75 &&
    median >= spacing * 0.35 &&
    median <= spacing * 1.7
  );
}

function clampOutline(outline: Quadrilateral, wood: Quadrilateral): Quadrilateral {
  const box = boundsOf(wood);
  return orderCorners(
    outline.map((point) => ({
      x: Math.min(box.right, Math.max(box.left, point.x)),
      y: Math.min(box.bottom, Math.max(box.top, point.y))
    }))
  );
}

function boundsOf(corners: Quadrilateral): GridRegion {
  return {
    left: Math.min(...corners.map((point) => point.x)),
    right: Math.max(...corners.map((point) => point.x)),
    top: Math.min(...corners.map((point) => point.y)),
    bottom: Math.max(...corners.map((point) => point.y))
  };
}
