import { describe, expect, it } from 'vitest';
import {
  createBoard,
  cycleStone,
  getChain,
  getEmptyRegions,
  getLiberties,
  neighbors,
  selectBoardSize,
  updateStone
} from './board';
import type { Board, Stone } from './types';

describe('createBoard', () => {
  it('creates exactly 81 empty intersections for a 9×9 board', () => {
    const board = createBoard(9);

    expect(board.size).toBe(9);
    expect(board.intersections).toHaveLength(9);
    expect(board.intersections.every((row) => row.length === 9)).toBe(true);
    expect(board.intersections.flat()).toHaveLength(81);
    expect(board.intersections.flat().every((stone) => stone === null)).toBe(true);
  });
});

describe('updateStone', () => {
  it('does not mutate the prior board matrix', () => {
    const board = createBoard(9);
    const nextBoard = updateStone(board, { x: 3, y: 4 }, 'black');

    expect(nextBoard.intersections).not.toBe(board.intersections);
    expect(nextBoard.intersections[4]).not.toBe(board.intersections[4]);
    expect(nextBoard.intersections[0]).toBe(board.intersections[0]);
    expect(board.intersections[4][3]).toBeNull();
    expect(nextBoard.intersections[4][3]).toBe('black');
  });

  it.each([
    { x: -1, y: 0 },
    { x: 0, y: -1 },
    { x: 9, y: 0 },
    { x: 0, y: 9 },
    { x: 1.5, y: 2 }
  ])('rejects out-of-bounds point $x,$y', (point) => {
    expect(() => updateStone(createBoard(9), point, 'black')).toThrow(RangeError);
  });
});

describe('cycleStone', () => {
  it('cycles empty to black to white to empty', () => {
    let board = createBoard(9);

    board = cycleStone(board, { x: 2, y: 5 });
    expect(board.intersections[5][2]).toBe('black');

    board = cycleStone(board, { x: 2, y: 5 });
    expect(board.intersections[5][2]).toBe('white');

    board = cycleStone(board, { x: 2, y: 5 });
    expect(board.intersections[5][2]).toBeNull();
  });

  it('rejects an out-of-bounds point before reading the matrix', () => {
    expect(() => cycleStone(createBoard(9), { x: 9, y: 9 })).toThrow(RangeError);
  });
});

describe('selectBoardSize', () => {
  it('returns the existing board when its size is reselected', () => {
    const board = updateStone(createBoard(9), { x: 0, y: 0 }, 'black');

    expect(selectBoardSize(board, 9)).toBe(board);
    expect(selectBoardSize(board, 9).intersections[0][0]).toBe('black');
  });

  it('returns an empty board when a different size is selected', () => {
    const board = updateStone(createBoard(9), { x: 0, y: 0 }, 'black');
    const resized = selectBoardSize(board, 13);

    expect(resized.size).toBe(13);
    expect(resized.intersections.flat().every((stone) => stone === null)).toBe(true);
  });
});

describe('neighbors', () => {
  const board = createBoard(9);

  it('returns the orthogonal neighbors of a corner, edge, and center', () => {
    expect(neighbors(board, { x: 0, y: 0 })).toEqual([
      { x: 1, y: 0 },
      { x: 0, y: 1 }
    ]);
    expect(neighbors(board, { x: 8, y: 3 })).toEqual([
      { x: 7, y: 3 },
      { x: 8, y: 2 },
      { x: 8, y: 4 }
    ]);
    expect(neighbors(board, { x: 4, y: 4 })).toEqual([
      { x: 5, y: 4 },
      { x: 3, y: 4 },
      { x: 4, y: 3 },
      { x: 4, y: 5 }
    ]);
  });
});

describe('connected groups', () => {
  it('finds a chain, its liberties, and separate empty regions', () => {
    let board = createBoard(9);
    for (const point of [
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 2 }
    ]) {
      board = updateStone(board, point, 'black');
    }
    board = updateStone(board, { x: 4, y: 4 }, 'white');

    expect(getChain(board, { x: 2, y: 1 })).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 },
      { x: 2, y: 2 }
    ]);
    expect(getLiberties(board, { x: 1, y: 1 })).toEqual([
      { x: 1, y: 0 },
      { x: 2, y: 0 },
      { x: 0, y: 1 },
      { x: 3, y: 1 },
      { x: 1, y: 2 },
      { x: 3, y: 2 },
      { x: 2, y: 3 }
    ]);
    expect(getChain(board, { x: 0, y: 0 })).toEqual([]);

    const regions = getEmptyRegions(board);
    expect(regions).toHaveLength(1);
    expect(regions[0].points).toHaveLength(77);
    expect(regions[0]).toMatchObject({ adjacentBlack: true, adjacentWhite: true });
  });

  it('flood-fills a completely filled 19×19 board iteratively', () => {
    const board = fillBoard(createBoard(19), 'black');

    expect(getChain(board, { x: 0, y: 0 })).toHaveLength(361);
    expect(getLiberties(board, { x: 10, y: 10 })).toEqual([]);
    expect(getEmptyRegions(board)).toEqual([]);
  });
});

function fillBoard(board: Board, stone: Stone): Board {
  return {
    size: board.size,
    intersections: board.intersections.map((row) => row.map(() => stone))
  };
}
