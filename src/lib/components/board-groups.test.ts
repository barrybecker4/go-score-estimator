import { describe, expect, it } from 'vitest';
import { createBoard, updateStone } from '#lib/go/board';
import { groupsFromStatuses, parsePointKey, territoryLists } from './board-groups';

describe('groupsFromStatuses', () => {
  it('builds one group per orthogonal chain with stable id', () => {
    let board = createBoard(9);
    board = updateStone(board, { x: 0, y: 0 }, 'black');
    board = updateStone(board, { x: 1, y: 0 }, 'black');
    board = updateStone(board, { x: 3, y: 0 }, 'white');

    const groups = groupsFromStatuses(board, {
      '0,0': 'alive',
      '1,0': 'alive',
      '3,0': 'dead'
    });

    expect(groups).toHaveLength(2);
    expect(groups.find((g) => g.id === '0,0')).toMatchObject({
      status: 'alive',
      unsure: false,
      points: [
        { x: 0, y: 0 },
        { x: 1, y: 0 }
      ]
    });
    expect(groups.find((g) => g.id === '3,0')).toMatchObject({
      status: 'dead',
      unsure: false,
      points: [{ x: 3, y: 0 }]
    });
  });

  it('maps unsure and ambiguous marks', () => {
    let board = createBoard(9);
    board = updateStone(board, { x: 0, y: 0 }, 'black');
    board = updateStone(board, { x: 2, y: 0 }, 'white');
    board = updateStone(board, { x: 4, y: 0 }, 'black');

    const groups = groupsFromStatuses(board, {
      '0,0': 'unsure-dead',
      '2,0': 'unsure-alive',
      '4,0': 'ambiguous'
    });

    expect(groups.find((g) => g.id === '0,0')).toMatchObject({ status: 'dead', unsure: true });
    expect(groups.find((g) => g.id === '2,0')).toMatchObject({ status: 'alive', unsure: true });
    expect(groups.find((g) => g.id === '4,0')).toMatchObject({ status: 'alive', unsure: true });
  });

  it('treats unmarked chains as alive and sure', () => {
    const board = updateStone(createBoard(9), { x: 1, y: 1 }, 'white');
    expect(groupsFromStatuses(board, {})).toEqual([
      { id: '1,1', points: [{ x: 1, y: 1 }], status: 'alive', unsure: false }
    ]);
  });
});

describe('helpers', () => {
  it('parses point keys and splits territory lists', () => {
    expect(parsePointKey('3,4')).toEqual({ x: 3, y: 4 });
    expect(parsePointKey('bad')).toBeNull();
    expect(territoryLists({ '0,0': 'black', '1,2': 'white', '2,2': 'black' })).toEqual({
      black: [
        { x: 0, y: 0 },
        { x: 2, y: 2 }
      ],
      white: [{ x: 1, y: 2 }]
    });
  });
});
