import { describe, expect, it } from 'vitest';
import { createBoard, updateStone } from './board';
import { escapeSgf, toSgf } from './sgf';

describe('SGF export', () => {
  it('escapes backslashes and closing brackets', () => {
    expect(escapeSgf('a]b\\c')).toBe('a\\]b\\\\c');
  });

  it('writes a setup position for 9, 13, and 19', () => {
    let board = createBoard(9);
    board = updateStone(board, { x: 0, y: 0 }, 'black');
    board = updateStone(board, { x: 8, y: 8 }, 'white');

    expect(
      toSgf({
        board,
        ruleset: 'japanese',
        komi: 6.5,
        deadPoints: [{ x: 0, y: 0 }],
        captured: { black: 2, white: 0 }
      })
    ).toBe(
      '(;GM[1]FF[4]SZ[9]KM[6.5]RU[Japanese]AB[aa]AW[ii]MA[aa]C[MA marks dead stones. Captured black stones: 2. Captured white stones: 0.])'
    );

    let mid = createBoard(13);
    mid = updateStone(mid, { x: 12, y: 0 }, 'black');
    expect(toSgf({ board: mid, ruleset: 'chinese', komi: 7.5 })).toContain('SZ[13]');
    expect(toSgf({ board: mid, ruleset: 'chinese', komi: 7.5 })).toContain('AB[ma]');
    expect(toSgf({ board: mid, ruleset: 'chinese', komi: 7.5 })).toContain('RU[Chinese]');

    let large = createBoard(19);
    large = updateStone(large, { x: 18, y: 18 }, 'white');
    const largeSgf = toSgf({ board: large, ruleset: 'japanese', komi: 6.5 });
    expect(largeSgf).toContain('SZ[19]');
    expect(largeSgf).toContain('AW[ss]');
  });

  it('does not invent a move sequence', () => {
    const board = updateStone(createBoard(9), { x: 3, y: 3 }, 'black');
    const sgf = toSgf({ board, ruleset: 'japanese', komi: 6.5 });

    expect(sgf.startsWith('(;')).toBe(true);
    expect(sgf.endsWith(')')).toBe(true);
    expect(sgf.split(';')).toHaveLength(2);
    expect(sgf).not.toContain(';B[');
    expect(sgf).not.toContain(';W[');
  });
});
