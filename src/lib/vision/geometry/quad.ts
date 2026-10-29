import type { BoardSize } from '#lib/go/types';

export type ImagePoint = { x: number; y: number };
export type Quadrilateral = [ImagePoint, ImagePoint, ImagePoint, ImagePoint];

export type QuadCandidate = {
  corners: ImagePoint[];
  area: number;
  imageArea: number;
  convex: boolean;
  edgeSupport: number;
};

export const minimumQuadScore = 0.2;

export function clampPoint(point: ImagePoint, width: number, height: number): ImagePoint {
  return {
    x: Math.min(width, Math.max(0, point.x)),
    y: Math.min(height, Math.max(0, point.y))
  };
}

export function defaultCorners(width: number, height: number): Quadrilateral {
  const insetX = width * 0.05;
  const insetY = height * 0.05;
  return [
    { x: insetX, y: insetY },
    { x: width - insetX, y: insetY },
    { x: width - insetX, y: height - insetY },
    { x: insetX, y: height - insetY }
  ];
}

export function quadrilateral(points: ImagePoint[]): Quadrilateral {
  if (points.length !== 4) throw new Error('A board outline needs four corners.');
  return [points[0], points[1], points[2], points[3]];
}

export function orderCorners(points: ImagePoint[]): Quadrilateral {
  const corners = quadrilateral(points);
  const center = {
    x: corners.reduce((sum, point) => sum + point.x, 0) / corners.length,
    y: corners.reduce((sum, point) => sum + point.y, 0) / corners.length
  };
  const ordered = [...corners].sort(
    (left, right) =>
      Math.atan2(left.y - center.y, left.x - center.x) -
      Math.atan2(right.y - center.y, right.x - center.x)
  );
  // Smallest x + y is the bottom-left when a board leans left. Pick the
  // rotation whose corners sit nearest the corners of the bounding box.
  const left = Math.min(...ordered.map((point) => point.x));
  const right = Math.max(...ordered.map((point) => point.x));
  const top = Math.min(...ordered.map((point) => point.y));
  const bottom = Math.max(...ordered.map((point) => point.y));
  const targets = [
    { x: left, y: top },
    { x: right, y: top },
    { x: right, y: bottom },
    { x: left, y: bottom }
  ];
  let start = 0;
  let bestError = Number.POSITIVE_INFINITY;
  for (let candidate = 0; candidate < ordered.length; candidate += 1) {
    let error = 0;
    for (let index = 0; index < ordered.length; index += 1) {
      const point = ordered[(candidate + index) % ordered.length];
      const target = targets[index];
      error += (point.x - target.x) ** 2 + (point.y - target.y) ** 2;
    }
    if (error < bestError) {
      bestError = error;
      start = candidate;
    }
  }
  return quadrilateral([...ordered.slice(start), ...ordered.slice(0, start)]);
}

export function isSelfIntersecting(corners: readonly ImagePoint[]): boolean {
  const [topLeft, topRight, bottomRight, bottomLeft] = corners;
  return (
    segmentsIntersect(topLeft, topRight, bottomRight, bottomLeft) ||
    segmentsIntersect(topRight, bottomRight, bottomLeft, topLeft)
  );
}

export function moveCorner(
  corners: Quadrilateral,
  index: number,
  point: ImagePoint,
  width: number,
  height: number
): Quadrilateral {
  const next = quadrilateral([...corners]);
  next[index] = clampPoint(point, width, height);
  return isSelfIntersecting(next) ? corners : next;
}

export function warpSide(boardSize: BoardSize): number {
  return Math.min(1200, boardSize * 64);
}

export const straightenedSide = warpSide(19);

export function scoreQuadrilateral(candidate: QuadCandidate): number {
  if (!candidate.convex || candidate.corners.length !== 4 || candidate.imageArea <= 0) return 0;

  const coverage = candidate.area / candidate.imageArea;
  if (coverage < 0.05 || coverage > 0.98) return 0;

  const corners = orderCorners(candidate.corners);
  if (isSelfIntersecting(corners)) return 0;

  const lengths = sideLengths(corners);
  const shortest = Math.min(...lengths);
  if (shortest <= 0) return 0;
  const ratio = Math.max(...lengths) / shortest;
  if (ratio > 4) return 0;

  const shape = 1 - (ratio - 1) / 4;
  const support = Math.min(1, Math.max(0, candidate.edgeSupport));
  return coverage * 0.5 + shape * 0.3 + support * 0.2;
}

export function selectCorners(
  candidates: QuadCandidate[],
  width: number,
  height: number
): { corners: Quadrilateral; confident: boolean } {
  let best: QuadCandidate | null = null;
  let bestScore = 0;

  for (const candidate of candidates) {
    const score = scoreQuadrilateral(candidate);
    if (score > bestScore) {
      best = candidate;
      bestScore = score;
    }
  }

  if (!best || bestScore < minimumQuadScore) {
    return { corners: defaultCorners(width, height), confident: false };
  }

  return { corners: orderCorners(best.corners), confident: true };
}

export function fittedSize(
  width: number,
  height: number,
  maxEdge = 1600
): { width: number; height: number } {
  const longest = Math.max(width, height);
  if (longest <= maxEdge) return { width, height };

  const scale = maxEdge / longest;
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale))
  };
}

function sideLengths(corners: Quadrilateral): number[] {
  return corners.map((start, index) => {
    const end = corners[(index + 1) % corners.length];
    return Math.hypot(end.x - start.x, end.y - start.y);
  });
}

function segmentsIntersect(
  startA: ImagePoint,
  endA: ImagePoint,
  startB: ImagePoint,
  endB: ImagePoint
): boolean {
  const first = cross(
    endA.x - startA.x,
    endA.y - startA.y,
    startB.x - startA.x,
    startB.y - startA.y
  );
  const second = cross(endA.x - startA.x, endA.y - startA.y, endB.x - startA.x, endB.y - startA.y);
  const third = cross(
    endB.x - startB.x,
    endB.y - startB.y,
    startA.x - startB.x,
    startA.y - startB.y
  );
  const fourth = cross(endB.x - startB.x, endB.y - startB.y, endA.x - startB.x, endA.y - startB.y);
  return first * second < 0 && third * fourth < 0;
}

function cross(ax: number, ay: number, bx: number, by: number): number {
  return ax * by - ay * bx;
}
