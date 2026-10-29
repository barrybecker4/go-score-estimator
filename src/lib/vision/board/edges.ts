import type { Mat } from '@techstark/opencv-js';
import {
  isSelfIntersecting,
  quadrilateral,
  type ImagePoint,
  type Quadrilateral
} from '../geometry/quad';
import { intersectLines, robustFit, type EdgeLine } from './line-fit';

export function snapToBoundary(
  corners: Quadrilateral,
  boundary: { x: number; y: number }[]
): Quadrilateral {
  if (boundary.length === 0) return quadrilateral(corners.map((corner) => ({ ...corner })));
  // Keep each corner at its input index. Sorting here pairs it with the wrong outer edge.
  return quadrilateral(
    corners.map((corner) => {
      let nearest = boundary[0];
      let nearestDistance = Number.POSITIVE_INFINITY;
      for (const point of boundary) {
        const distance = (point.x - corner.x) ** 2 + (point.y - corner.y) ** 2;
        if (distance < nearestDistance) {
          nearest = point;
          nearestDistance = distance;
        }
      }
      return nearest;
    })
  );
}

export function extendToBoardEdge(
  source: Mat,
  snapped: Quadrilateral,
  outer: Quadrilateral
): Quadrilateral {
  return quadrilateral(
    snapped.map((corner, index) => {
      const target = outer[index];
      const dx = target.x - corner.x;
      const dy = target.y - corner.y;
      const length = Math.hypot(dx, dy);
      if (length < 1) return corner;
      let best = corner;
      const limit = Math.min(length, 16);
      for (let distance = 0; distance <= limit; distance += 0.5) {
        const x = Math.round(corner.x + (dx * distance) / length);
        const y = Math.round(corner.y + (dy * distance) / length);
        if (x < 0 || y < 0 || x >= source.cols || y >= source.rows) break;
        if (!isShadowedWood(source, x, y)) break;
        best = { x, y };
      }
      return best;
    })
  );
}

// A stone on a corner hides the wood there, so the contour corner sits on the stone.
// The two board edges are still visible beside the stone; their intersection is the corner.
export function traceBoardEdges(source: Mat, outer: Quadrilateral): Quadrilateral | null {
  const center = {
    x: outer.reduce((sum, point) => sum + point.x, 0) / outer.length,
    y: outer.reduce((sum, point) => sum + point.y, 0) / outer.length
  };
  const lines: EdgeLine[] = [];
  for (let index = 0; index < outer.length; index += 1) {
    const line = fitBoardEdge(source, outer[index], outer[(index + 1) % outer.length], center);
    if (!line) return null;
    lines.push(line);
  }

  const traced: ImagePoint[] = [];
  for (let index = 0; index < outer.length; index += 1) {
    const previous = lines[(index + 3) % lines.length];
    const next = lines[index];
    const point = intersectLines(previous, next);
    if (!point) return null;
    traced.push(point);
  }
  return quadrilateral(traced);
}

export function cornersPastOcclusion(
  onWood: Quadrilateral,
  traced: Quadrilateral,
  outer: Quadrilateral
): Quadrilateral {
  const center = {
    x: outer.reduce((sum, point) => sum + point.x, 0) / outer.length,
    y: outer.reduce((sum, point) => sum + point.y, 0) / outer.length
  };
  const chosen = quadrilateral(
    onWood.map((corner, index) => {
      const tracedCorner = traced[index];
      const pulledIn = Math.hypot(tracedCorner.x - corner.x, tracedCorner.y - corner.y);
      const nearOuter = Math.hypot(
        tracedCorner.x - outer[index].x,
        tracedCorner.y - outer[index].y
      );
      if (pulledIn <= 12 || nearOuter >= 40) return corner;
      return stepToward(tracedCorner, center, 3);
    })
  );
  return isSelfIntersecting(chosen) ? onWood : chosen;
}

function fitBoardEdge(
  source: Mat,
  start: ImagePoint,
  end: ImagePoint,
  center: ImagePoint
): EdgeLine | null {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length < 8) return null;
  const normal = outwardNormal(dx, dy, length, start, end, center);
  const samples = sampleEdgePoints(source, start, dx, dy, length, normal);
  if (samples.length < 8) return null;
  return lineFromSamples(samples, dx, dy);
}

function outwardNormal(
  dx: number,
  dy: number,
  length: number,
  start: ImagePoint,
  end: ImagePoint,
  center: ImagePoint
): ImagePoint {
  let normalX = -dy / length;
  let normalY = dx / length;
  const midX = (start.x + end.x) / 2;
  const midY = (start.y + end.y) / 2;
  if (normalX * (midX - center.x) + normalY * (midY - center.y) < 0) {
    normalX = -normalX;
    normalY = -normalY;
  }
  return { x: normalX, y: normalY };
}

function sampleEdgePoints(
  source: Mat,
  start: ImagePoint,
  dx: number,
  dy: number,
  length: number,
  normal: ImagePoint
): ImagePoint[] {
  const inward = Math.max(24, length * 0.12);
  const outward = 12;
  const samples: ImagePoint[] = [];
  for (let step = 0; step < 48; step += 1) {
    const t = 0.08 + (0.84 * step) / 47;
    const originX = start.x + dx * t - normal.x * inward;
    const originY = start.y + dy * t - normal.y * inward;
    let edge: ImagePoint | null = null;
    const limit = (inward + outward) / 0.5;
    for (let sample = 0; sample <= limit; sample += 1) {
      const x = Math.round(originX + normal.x * sample * 0.5);
      const y = Math.round(originY + normal.y * sample * 0.5);
      if (x < 0 || y < 0 || x >= source.cols || y >= source.rows) break;
      if (isYellowWood(source, x, y)) edge = { x, y };
    }
    if (edge) samples.push(edge);
  }
  return samples;
}

function lineFromSamples(samples: ImagePoint[], dx: number, dy: number): EdgeLine | null {
  const alongX = Math.abs(dx) >= Math.abs(dy);
  const fit = robustFit(
    samples.map((point) => (alongX ? point.x : point.y)),
    samples.map((point) => (alongX ? point.y : point.x))
  );
  if (!fit) return null;
  return alongX
    ? { a: fit.slope, b: -1, c: -fit.intercept }
    : { a: 1, b: -fit.slope, c: fit.intercept };
}

function isShadowedWood(source: Mat, x: number, y: number): boolean {
  const pixel = source.ucharPtr(y, x) as number[];
  const red = pixel[0];
  const green = pixel[1];
  const blue = pixel[2];
  return red > 100 && green > 80 && green - blue > -5 && Math.abs(red - green) < 50;
}

function isYellowWood(source: Mat, x: number, y: number): boolean {
  const pixel = source.ucharPtr(y, x) as number[];
  const red = pixel[0];
  const green = pixel[1];
  const blue = pixel[2];
  return red > 120 && green > 105 && green - blue > 18 && Math.abs(red - green) < 55 && blue < 190;
}

function stepToward(point: ImagePoint, target: ImagePoint, distance: number): ImagePoint {
  const dx = target.x - point.x;
  const dy = target.y - point.y;
  const length = Math.hypot(dx, dy);
  if (length < 1) return point;
  const step = Math.min(distance, length);
  return { x: point.x + (dx * step) / length, y: point.y + (dy * step) / length };
}
