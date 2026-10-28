import type { ImagePoint } from '../geometry/quad';

export type EdgeLine = { a: number; b: number; c: number };

export function robustFit(
  independent: number[],
  dependent: number[]
): { slope: number; intercept: number } | null {
  const random = randomGenerator(0x5eed);
  let bestSlope = 0;
  let bestIntercept = 0;
  let bestCount = 0;
  const count = independent.length;
  for (let attempt = 0; attempt < 80; attempt += 1) {
    const first = Math.floor(random() * count);
    let second = Math.floor(random() * count);
    if (second === first) second = (second + 1) % count;
    const span = independent[second] - independent[first];
    if (Math.abs(span) < 1e-3) continue;
    const slope = (dependent[second] - dependent[first]) / span;
    const intercept = dependent[first] - slope * independent[first];
    let inliers = 0;
    for (let index = 0; index < count; index += 1) {
      if (Math.abs(dependent[index] - (slope * independent[index] + intercept)) < 2.5) inliers += 1;
    }
    if (inliers > bestCount) {
      bestCount = inliers;
      bestSlope = slope;
      bestIntercept = intercept;
    }
  }
  if (bestCount < Math.max(6, count * 0.4)) return null;

  const usedIndependent: number[] = [];
  const usedDependent: number[] = [];
  for (let index = 0; index < count; index += 1) {
    if (Math.abs(dependent[index] - (bestSlope * independent[index] + bestIntercept)) < 2.5) {
      usedIndependent.push(independent[index]);
      usedDependent.push(dependent[index]);
    }
  }
  return leastSquares(usedIndependent, usedDependent);
}

export function leastSquares(
  independent: number[],
  dependent: number[]
): { slope: number; intercept: number } | null {
  const count = independent.length;
  if (count < 2) return null;
  let sumX = 0;
  let sumY = 0;
  let sumXX = 0;
  let sumXY = 0;
  for (let index = 0; index < count; index += 1) {
    sumX += independent[index];
    sumY += dependent[index];
    sumXX += independent[index] * independent[index];
    sumXY += independent[index] * dependent[index];
  }
  const denominator = count * sumXX - sumX * sumX;
  if (Math.abs(denominator) < 1e-3) return null;
  const slope = (count * sumXY - sumX * sumY) / denominator;
  return { slope, intercept: (sumY - slope * sumX) / count };
}

export function intersectLines(first: EdgeLine, second: EdgeLine): ImagePoint | null {
  const determinant = first.a * second.b - second.a * first.b;
  if (Math.abs(determinant) < 1e-6) return null;
  return {
    x: (first.c * second.b - second.c * first.b) / determinant,
    y: (first.a * second.c - second.a * first.c) / determinant
  };
}

export function randomGenerator(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
}
