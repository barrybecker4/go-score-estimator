import { describe, expect, it } from 'vitest';
import { createBoard, updateStone } from './board';
import {
  aliveFloor,
  aliveMeanThreshold,
  chainKey,
  classifyChains,
  deadCeiling,
  deadMeanThreshold,
  deadPoints,
  decisionsWithOverrides,
  thresholdsForStrictness,
  toSignboard,
  toggledStatus,
  type ChainDecision
} from './life-death';
import type { Board, Stone } from './types';

describe('life and death thresholds', () => {
  it('keeps the ownership cutoffs in one place', () => {
    expect(aliveMeanThreshold).toBe(0.8);
    expect(aliveFloor).toBe(0.35);
    expect(deadMeanThreshold).toBe(-0.8);
    expect(deadCeiling).toBe(-0.35);
  });

  it('maps strictness 1 to today’s cutoffs', () => {
    expect(thresholdsForStrictness(1)).toEqual({
      aliveMean: aliveMeanThreshold,
      aliveFloor,
      deadMean: deadMeanThreshold,
      deadCeiling
    });
  });

  it('maps strictness 0 to accept every best guess', () => {
    expect(thresholdsForStrictness(0)).toBe('accept-guesses');
  });

  it('scales cutoffs linearly between 0 and 1', () => {
    const thresholds = thresholdsForStrictness(0.55);
    expect(thresholds).not.toBe('accept-guesses');
    if (thresholds === 'accept-guesses') return;
    expect(thresholds.aliveMean).toBeCloseTo(0.44);
    expect(thresholds.aliveFloor).toBeCloseTo(0.1925);
    expect(thresholds.deadMean).toBeCloseTo(-0.44);
    expect(thresholds.deadCeiling).toBeCloseTo(-0.1925);
  });
});

describe('classifyChains', () => {
  it('marks a chain alive at the exact mean and floor boundaries', () => {
    const atMean = place(createBoard(9), [[0, 0, 'black']]);
    const meanOwnership = fill(9, aliveMeanThreshold);
    const atFloor = place(createBoard(9), [
      [0, 1, 'black'],
      [1, 1, 'black'],
      [2, 1, 'black'],
      [3, 1, 'black']
    ]);
    const floorOwnership = fill(9, 0);
    floorOwnership[1][0] = aliveFloor;
    floorOwnership[1][1] = 1;
    floorOwnership[1][2] = 1;
    floorOwnership[1][3] = 1;

    expect(statusOf(classifyChains(atMean, meanOwnership), 'black')).toBe('alive');
    expect(statusOf(classifyChains(atFloor, floorOwnership), 'black')).toBe('alive');
  });

  it('marks a chain ambiguous when the mean is just below the alive cutoff', () => {
    const board = place(createBoard(9), [[0, 0, 'black']]);
    const ownership = fill(9, 0.799);

    expect(statusOf(classifyChains(board, ownership), 'black')).toBe('ambiguous');
  });

  it('marks a chain ambiguous when any point is just below the alive floor', () => {
    const board = place(createBoard(9), [
      [0, 0, 'black'],
      [1, 0, 'black'],
      [2, 0, 'black'],
      [3, 0, 'black']
    ]);
    const ownership = fill(9, 0);
    ownership[0][0] = 0.349;
    for (let x = 1; x <= 3; x += 1) ownership[0][x] = 1;

    expect(statusOf(classifyChains(board, ownership), 'black')).toBe('ambiguous');
  });

  it('marks a chain dead at the exact mean and ceiling boundaries', () => {
    const atMean = place(createBoard(9), [[0, 0, 'black']]);
    const meanOwnership = fill(9, deadMeanThreshold);
    const atCeiling = place(createBoard(9), [
      [0, 1, 'black'],
      [1, 1, 'black'],
      [2, 1, 'black'],
      [3, 1, 'black']
    ]);
    const ceilingOwnership = fill(9, 0);
    ceilingOwnership[1][0] = deadCeiling;
    ceilingOwnership[1][1] = -1;
    ceilingOwnership[1][2] = -1;
    ceilingOwnership[1][3] = -1;

    expect(statusOf(classifyChains(atMean, meanOwnership), 'black')).toBe('dead');
    expect(statusOf(classifyChains(atCeiling, ceilingOwnership), 'black')).toBe('dead');
  });

  it('marks a chain ambiguous when the mean is just above the dead cutoff', () => {
    const board = place(createBoard(9), [[4, 4, 'white']]);
    const ownership = fill(9, 0.799);

    expect(statusOf(classifyChains(board, ownership), 'white')).toBe('ambiguous');
  });

  it('marks a chain ambiguous when any point is just above the dead ceiling', () => {
    const board = place(createBoard(9), [
      [0, 3, 'black'],
      [1, 3, 'black'],
      [2, 3, 'black'],
      [3, 3, 'black']
    ]);
    const ownership = fill(9, 0);
    ownership[3][0] = -0.349;
    for (let x = 1; x <= 3; x += 1) ownership[3][x] = -1;

    expect(statusOf(classifyChains(board, ownership), 'black')).toBe('ambiguous');
  });

  it('reads ownership from the chain color’s perspective', () => {
    const board = place(createBoard(9), [
      [0, 0, 'white'],
      [1, 0, 'white'],
      [5, 5, 'white']
    ]);
    const ownership = fill(9, 0);
    ownership[0][0] = -0.9;
    ownership[0][1] = -0.9;
    ownership[5][5] = 0.9;

    const chains = classifyChains(board, ownership);
    expect(statusOf(chains, 'white', 2)).toBe('alive');
    expect(statusOf(chains, 'white', 1)).toBe('dead');
  });

  it('classifies separate chains and ignores empty points', () => {
    const board = place(createBoard(9), [
      [0, 0, 'black'],
      [8, 8, 'white']
    ]);
    const ownership = fill(9, 0.2);
    ownership[0][0] = 0.95;
    ownership[8][8] = -0.95;

    const chains = classifyChains(board, ownership);
    expect(chains).toHaveLength(2);
    expect(statusOf(chains, 'black')).toBe('alive');
    expect(statusOf(chains, 'white')).toBe('alive');
    expect(deadPoints(chains)).toEqual([]);
  });

  it('collects every stone in a dead chain', () => {
    const board = place(createBoard(9), [
      [1, 1, 'white'],
      [1, 2, 'white']
    ]);
    const ownership = fill(9, 0.95);

    expect(deadPoints(classifyChains(board, ownership))).toEqual([
      { x: 1, y: 1 },
      { x: 1, y: 2 }
    ]);
  });

  it('accepts every best guess when strictness is 0', () => {
    const board = place(createBoard(9), [
      [0, 0, 'black'],
      [4, 4, 'black']
    ]);
    const ownership = fill(9, 0);
    ownership[0][0] = 0.4;
    ownership[4][4] = -0.4;

    const chains = classifyChains(board, ownership, thresholdsForStrictness(0));
    expect(statusOf(chains, 'black', 1)).toBe('alive');
    expect(
      chains.find((chain) => chain.color === 'black' && chain.points[0].x === 4)?.status
    ).toBe('dead');
    expect(chains.every((chain) => chain.status !== 'ambiguous')).toBe(true);
  });

  it('marks fewer groups ambiguous at a milder strictness', () => {
    const board = place(createBoard(9), [[0, 0, 'black']]);
    const ownership = fill(9, 0.5);

    expect(statusOf(classifyChains(board, ownership), 'black')).toBe('ambiguous');
    expect(
      statusOf(classifyChains(board, ownership, thresholdsForStrictness(0.55)), 'black')
    ).toBe('alive');
  });
});

describe('best guesses for unsure groups', () => {
  it('counts an unsure group as alive when ownership leans its way', () => {
    const board = place(createBoard(9), [[0, 0, 'black']]);
    const chains = classifyChains(board, fill(9, 0.4));

    expect(chains[0].status).toBe('ambiguous');
    expect(chains[0].guess).toBe('alive');
    expect(deadPoints(chains)).toEqual([]);
  });

  it('counts an unsure group as dead when ownership leans against it', () => {
    const board = place(createBoard(9), [[0, 0, 'black']]);
    const chains = classifyChains(board, fill(9, -0.4));

    expect(chains[0].status).toBe('ambiguous');
    expect(chains[0].guess).toBe('dead');
    expect(deadPoints(chains)).toEqual([{ x: 0, y: 0 }]);
  });

  it('counts groups as alive when there is no ownership reading', () => {
    const board = place(createBoard(9), [[0, 0, 'black']]);
    const chains = classifyChains(board, []);

    expect(chains[0].guess).toBe('alive');
    expect(deadPoints(chains)).toEqual([]);
  });
});

describe('toSignboard', () => {
  it('uses 1 for black, -1 for white, and 0 for empty', () => {
    const board = place(createBoard(9), [
      [0, 1, 'black'],
      [2, 1, 'white']
    ]);

    const signboard = toSignboard(board);
    expect(signboard).toHaveLength(9);
    expect(signboard[1][0]).toBe(1);
    expect(signboard[1][2]).toBe(-1);
    expect(signboard[0][0]).toBe(0);
  });
});

describe('group decisions', () => {
  it('overrides one chain and toggles every stone in it', () => {
    const board = place(createBoard(9), [
      [0, 0, 'black'],
      [1, 0, 'black'],
      [4, 4, 'white']
    ]);
    const chains = classifyChains(board, fill(9, 0));
    const black = chains.find((chain) => chain.color === 'black');
    if (!black) throw new Error('missing black chain');

    const overridden = decisionsWithOverrides(chains, { [chainKey(black.points)]: 'dead' });

    expect(overridden.find((chain) => chain.color === 'black')?.status).toBe('dead');
    expect(overridden.find((chain) => chain.color === 'white')?.status).toBe('ambiguous');
    expect(toggledStatus('alive')).toBe('dead');
    expect(toggledStatus('dead')).toBe('alive');
    expect(deadPoints(overridden)).toEqual(black.points);
  });
});

function place(board: Board, stones: [number, number, Stone][]): Board {
  return stones.reduce((current, [x, y, stone]) => updateStone(current, { x, y }, stone), board);
}

function fill(size: number, value: number): number[][] {
  return Array.from({ length: size }, () => Array<number>(size).fill(value));
}

function statusOf(chains: ChainDecision[], color: Stone, stones?: number): string | undefined {
  return chains.find(
    (chain) => chain.color === color && (stones === undefined || chain.points.length === stones)
  )?.status;
}
