import { describe, expect, it } from 'vitest';
import { createBoard, cycleStone, selectBoardSize, updateStone } from './board';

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
