import { describe, expect, it } from 'vitest';
import { createBoard, updateStone } from '#lib/go/board';
import { applyStoneTool } from './stone-tool';

describe('applyStoneTool', () => {
  it('places black or white on an empty point', () => {
    const board = createBoard(9);
    expect(applyStoneTool(board, { x: 0, y: 0 }, 'black')?.intersections[0][0]).toBe('black');
    expect(applyStoneTool(board, { x: 1, y: 0 }, 'white')?.intersections[0][1]).toBe('white');
  });

  it('removes a stone when tapping the same colour', () => {
    let board = updateStone(createBoard(9), { x: 2, y: 2 }, 'black');
    board = applyStoneTool(board, { x: 2, y: 2 }, 'black')!;
    expect(board.intersections[2][2]).toBeNull();

    board = updateStone(board, { x: 3, y: 3 }, 'white');
    board = applyStoneTool(board, { x: 3, y: 3 }, 'white')!;
    expect(board.intersections[3][3]).toBeNull();
  });

  it('replaces the opposite colour when placing', () => {
    const board = updateStone(createBoard(9), { x: 1, y: 1 }, 'black');
    expect(applyStoneTool(board, { x: 1, y: 1 }, 'white')?.intersections[1][1]).toBe('white');
  });

  it('erases a stone and no-ops on empty', () => {
    const board = updateStone(createBoard(9), { x: 4, y: 4 }, 'white');
    expect(applyStoneTool(board, { x: 4, y: 4 }, 'erase')?.intersections[4][4]).toBeNull();
    expect(applyStoneTool(createBoard(9), { x: 0, y: 0 }, 'erase')).toBeNull();
  });
});
