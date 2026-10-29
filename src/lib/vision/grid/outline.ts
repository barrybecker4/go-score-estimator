import { orderCorners, type Quadrilateral } from '../geometry/quad';
import type { GridRegion, LocatedGrid } from './locate';

export function cornersForBoard(
  grid: LocatedGrid | null,
  wood: Quadrilateral | null
): Quadrilateral | null {
  if (!grid) return wood;
  if (wood && (woodFitsGrid(wood, grid) || gridLiesInsideBoard(wood, grid))) return wood;
  const outline = gridOutline(grid);
  return wood ? clampOutline(outline, wood) : outline;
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
