import { getChain } from './board';
import type { Board, GroupStatus, Point, Stone } from './types';

export const aliveMeanThreshold = 0.8;
export const aliveFloor = 0.35;
export const deadMeanThreshold = -0.8;
export const deadCeiling = -0.35;

export type ChainDecision = {
  color: Exclude<Stone, null>;
  points: Point[];
  status: GroupStatus;
  guess: 'alive' | 'dead';
};

export function toSignboard(board: Board): number[][] {
  return board.intersections.map((row) =>
    row.map((stone) => (stone === 'black' ? 1 : stone === 'white' ? -1 : 0))
  );
}

export function classifyChains(board: Board, ownership: number[][]): ChainDecision[] {
  const seen = new Set<string>();
  const chains: ChainDecision[] = [];

  for (let y = 0; y < board.size; y += 1) {
    for (let x = 0; x < board.size; x += 1) {
      const color = board.intersections[y][x];
      const key = `${x},${y}`;
      if (color === null || seen.has(key)) continue;

      const points = getChain(board, { x, y });
      for (const point of points) seen.add(`${point.x},${point.y}`);
      chains.push({ color, points, ...chainStatus(color, points, ownership) });
    }
  }

  return chains;
}

export function chainKey(points: readonly Point[]): string {
  return points.map((point) => `${point.x},${point.y}`).join('|');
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
    .sort((left, right) => left.y - right.y || left.x - right.x);
}

function chainStatus(
  color: Exclude<Stone, null>,
  points: readonly Point[],
  ownership: number[][]
): { status: GroupStatus; guess: 'alive' | 'dead' } {
  const values = points.map((point) => oriented(color, ownership[point.y]?.[point.x]));
  const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
  const lowest = Math.min(...values);
  const highest = Math.max(...values);

  if (mean >= aliveMeanThreshold && lowest >= aliveFloor)
    return { status: 'alive', guess: 'alive' };
  if (mean <= deadMeanThreshold && highest <= deadCeiling) return { status: 'dead', guess: 'dead' };
  return { status: 'ambiguous', guess: Number.isFinite(mean) && mean < 0 ? 'dead' : 'alive' };
}

function oriented(color: Exclude<Stone, null>, value: number | undefined): number {
  if (typeof value !== 'number') return Number.NaN;
  return color === 'black' ? value : -value;
}
