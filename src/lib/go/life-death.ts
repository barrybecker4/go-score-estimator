import { comparePoints, getChain, pointKey } from './board';
import type { Board, GroupStatus, Point, Stone } from './types';

export const aliveMeanThreshold = 0.8;
export const aliveFloor = 0.35;
export const deadMeanThreshold = -0.8;
export const deadCeiling = -0.35;

export type LifeDeathThresholds = {
  aliveMean: number;
  aliveFloor: number;
  deadMean: number;
  deadCeiling: number;
};

export type StrictnessThresholds = LifeDeathThresholds | 'accept-guesses';

export type ChainDecision = {
  color: Exclude<Stone, null>;
  points: Point[];
  status: GroupStatus;
  guess: 'alive' | 'dead';
};

export function thresholdsForStrictness(strictness: number): StrictnessThresholds {
  const s = Math.min(1, Math.max(0, strictness));
  if (s === 0) return 'accept-guesses';
  return {
    aliveMean: s * aliveMeanThreshold,
    aliveFloor: s * aliveFloor,
    deadMean: -s * aliveMeanThreshold,
    deadCeiling: -s * aliveFloor
  };
}

export function toSignboard(board: Board): number[][] {
  return board.intersections.map((row) =>
    row.map((stone) => (stone === 'black' ? 1 : stone === 'white' ? -1 : 0))
  );
}

export function classifyChains(
  board: Board,
  ownership: number[][],
  thresholds: StrictnessThresholds = thresholdsForStrictness(1)
): ChainDecision[] {
  const seen = new Set<string>();
  const chains: ChainDecision[] = [];

  for (let y = 0; y < board.size; y += 1) {
    for (let x = 0; x < board.size; x += 1) {
      const color = board.intersections[y][x];
      const key = pointKey({ x, y });
      if (color === null || seen.has(key)) continue;

      const points = getChain(board, { x, y });
      for (const point of points) seen.add(pointKey(point));
      chains.push({ color, points, ...chainStatus(color, points, ownership, thresholds) });
    }
  }

  return chains;
}

export function chainKey(points: readonly Point[]): string {
  return points.map(pointKey).join('|');
}

export function decisionsWithOverrides(
  chains: readonly ChainDecision[],
  overrides: Readonly<Record<string, GroupStatus>>
): ChainDecision[] {
  return chains.map((chain) => {
    const status = overrides[chainKey(chain.points)];
    return status && status !== 'ambiguous' ? { ...chain, status, guess: status } : chain;
  });
}

export function scoringStatus(chain: ChainDecision): 'alive' | 'dead' {
  return chain.status === 'ambiguous' ? chain.guess : chain.status;
}

export function toggledStatus(status: 'alive' | 'dead'): 'alive' | 'dead' {
  return status === 'dead' ? 'alive' : 'dead';
}

export function deadPoints(chains: readonly ChainDecision[]): Point[] {
  return chains
    .filter((chain) => scoringStatus(chain) === 'dead')
    .flatMap((chain) => chain.points)
    .sort(comparePoints);
}

function chainStatus(
  color: Exclude<Stone, null>,
  points: readonly Point[],
  ownership: number[][],
  thresholds: StrictnessThresholds
): { status: GroupStatus; guess: 'alive' | 'dead' } {
  const values = points.map((point) => oriented(color, ownership[point.y]?.[point.x]));
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const lowest = Math.min(...values);
  const highest = Math.max(...values);
  const guess: 'alive' | 'dead' = Number.isFinite(mean) && mean < 0 ? 'dead' : 'alive';

  if (thresholds === 'accept-guesses') return { status: guess, guess };

  if (mean >= thresholds.aliveMean && lowest >= thresholds.aliveFloor)
    return { status: 'alive', guess: 'alive' };
  if (mean <= thresholds.deadMean && highest <= thresholds.deadCeiling)
    return { status: 'dead', guess: 'dead' };
  return { status: 'ambiguous', guess };
}

function oriented(color: Exclude<Stone, null>, value: number | undefined): number {
  if (typeof value !== 'number') return Number.NaN;
  return color === 'black' ? value : -value;
}
