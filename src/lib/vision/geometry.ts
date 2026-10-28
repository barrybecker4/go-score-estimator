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

export function orderCorners(points: ImagePoint[]): Quadrilateral {
  if (points.length !== 4) throw new Error('A board outline needs four corners.');

  const scored = points.map((point) => ({
    point,
    sum: point.x + point.y,
    diff: point.x - point.y
  }));
  return [
    scored.reduce((best, item) => (item.sum < best.sum ? item : best)).point,
    scored.reduce((best, item) => (item.diff > best.diff ? item : best)).point,
    scored.reduce((best, item) => (item.sum > best.sum ? item : best)).point,
    scored.reduce((best, item) => (item.diff < best.diff ? item : best)).point
  ];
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
  const next = [...corners] as Quadrilateral;
  next[index] = clampPoint(point, width, height);
  return isSelfIntersecting(next) ? corners : next;
}

export function warpSide(boardSize: BoardSize): number {
  return Math.min(1200, boardSize * 64);
}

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

export function mapToSquare(corners: Quadrilateral, side: number, point: ImagePoint): ImagePoint {
  const homography = squareHomography(corners, side);
  const denominator = homography[6] * point.x + homography[7] * point.y + 1;
  if (Math.abs(denominator) < 1e-8) {
    throw new Error('The corners do not form a usable board outline.');
  }

  return {
    x: (homography[0] * point.x + homography[1] * point.y + homography[2]) / denominator,
    y: (homography[3] * point.x + homography[4] * point.y + homography[5]) / denominator
  };
}

export function mapFromSquare(corners: Quadrilateral, side: number, point: ImagePoint): ImagePoint {
  const inverse = invertHomography(squareHomography(corners, side));
  const denominator = inverse[6] * point.x + inverse[7] * point.y + 1;
  if (Math.abs(denominator) < 1e-8) {
    throw new Error('The corners do not form a usable board outline.');
  }

  return {
    x: (inverse[0] * point.x + inverse[1] * point.y + inverse[2]) / denominator,
    y: (inverse[3] * point.x + inverse[4] * point.y + inverse[5]) / denominator
  };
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

function invertHomography(homography: number[]): number[] {
  const [a, b, c, d, e, f, g, h] = homography;
  const cofactor = [
    e - f * h,
    c * h - b,
    b * f - c * e,
    f * g - d,
    a - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d
  ];
  const determinant = a * cofactor[0] + b * cofactor[3] + c * cofactor[6];
  if (Math.abs(determinant) < 1e-8) {
    throw new Error('The corners do not form a usable board outline.');
  }
  const inverse = cofactor.map((value) => value / determinant);
  return inverse.slice(0, 8).map((value) => value / inverse[8]);
}

function squareHomography(corners: Quadrilateral, side: number): number[] {
  const destination = [
    { x: 0, y: 0 },
    { x: side, y: 0 },
    { x: side, y: side },
    { x: 0, y: side }
  ];
  const rows = corners.flatMap((source, index) => {
    const target = destination[index];
    return [
      [source.x, source.y, 1, 0, 0, 0, -target.x * source.x, -target.x * source.y, target.x],
      [0, 0, 0, source.x, source.y, 1, -target.y * source.x, -target.y * source.y, target.y]
    ];
  });
  return solve(rows);
}

function solve(rows: number[][]): number[] {
  const matrix = rows.map((row) => row.slice());
  const size = matrix.length;

  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(matrix[row][column]) > Math.abs(matrix[pivot][column])) pivot = row;
    }

    [matrix[column], matrix[pivot]] = [matrix[pivot], matrix[column]];
    const divisor = matrix[column][column];
    if (Math.abs(divisor) < 1e-10) {
      throw new Error('The corners do not form a usable board outline.');
    }

    for (let columnIndex = column; columnIndex <= size; columnIndex += 1) {
      matrix[column][columnIndex] /= divisor;
    }

    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = matrix[row][column];
      for (let columnIndex = column; columnIndex <= size; columnIndex += 1) {
        matrix[row][columnIndex] -= factor * matrix[column][columnIndex];
      }
    }
  }

  return matrix.map((row) => row[size]);
}
