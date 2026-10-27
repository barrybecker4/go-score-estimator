import { describe, expect, it } from 'vitest';
import { createBoard, cycleStone, updateStone } from './board';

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
});
