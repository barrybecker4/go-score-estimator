import { describe, expect, it } from 'vitest';
import { hybridTerritoryFromOwnership } from './hybrid-territory';
import type { Board, BoardSize, Stone } from './types';

describe('hybridTerritoryFromOwnership', () => {
  it('assigns high-confidence empties from ownership when seki veto does not fire', () => {
    // Contested three-point pocket with strong black ownership (mean above τ_seki).
    const board = fromDiagram(`
      #.O######
      #.O######
      #.O######
      #########
      #########
      #########
      #########
      #########
      #########
    `);
    const ownership = fill(9, 0);
    ownership[0][1] = 0.85;
    ownership[1][1] = 0.8;
    ownership[2][1] = 0.75;

    const result = hybridTerritoryFromOwnership(board, ownership);

    expect(result.blackTerritory).toEqual([
      { x: 1, y: 0 },
      { x: 1, y: 1 },
      { x: 1, y: 2 }
    ]);
    expect(result.neutral).toEqual([]);
  });

  it('falls back to enclosure for low-confidence single-color regions', () => {
    const board = fromDiagram(`
      #####....
      #.###....
      #####....
      .........
      .........
      .........
      .........
      .........
      .........
    `);
    const ownership = fill(9, 0.1);

    const result = hybridTerritoryFromOwnership(board, ownership);

    expect(result.blackTerritory).toContainEqual({ x: 1, y: 1 });
  });

  it('keeps classic two-point seki liberties neutral under the seki veto', () => {
    const board = fromDiagram(`
      ##OO#....
      #..O#....
      ##OO#....
      #####....
      .........
      .........
      .........
      .........
      .........
    `);
    // Mild lean toward black — below seki mean threshold so the pocket stays neutral.
    const ownership = fill(9, 0);
    ownership[1][1] = 0.3;
    ownership[1][2] = 0.2;

    const result = hybridTerritoryFromOwnership(board, ownership);

    expect(result.neutral).toEqual(
      expect.arrayContaining([
        { x: 1, y: 1 },
        { x: 2, y: 1 }
      ])
    );
    expect(result.blackTerritory).not.toContainEqual({ x: 1, y: 1 });
    expect(result.whiteTerritory).not.toContainEqual({ x: 2, y: 1 });
  });

  it('still assigns high-confidence points inside a large contested empty sea', () => {
    const board = fromDiagram(`
      #........
      .........
      .........
      .........
      .........
      .........
      .........
      .........
      ........O
    `);
    const ownership = fill(9, 0.1);
    ownership[0][1] = 0.35;
    ownership[8][7] = -0.32;

    const result = hybridTerritoryFromOwnership(board, ownership);

    expect(result.blackTerritory).toContainEqual({ x: 1, y: 0 });
    expect(result.whiteTerritory).toContainEqual({ x: 7, y: 8 });
  });

  it('leaves weak early-game ownership unmarked below the early threshold', () => {
    const board = fromDiagram(`
      #........
      .........
      .........
      .........
      .........
      .........
      .........
      .........
      ........O
    `);
    const ownership = fill(9, 0.1);

    const result = hybridTerritoryFromOwnership(board, ownership, 0.18);

    expect(result.blackTerritory).toEqual([]);
    expect(result.whiteTerritory).toEqual([]);
    expect(result.neutral.length).toBe(79);
  });
});

function fill(size: number, value: number): number[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => value));
}

function fromDiagram(diagram: string): Board {
  const rows = diagram
    .trim()
    .split('\n')
    .map((row) => row.trim());
  if (rows.length !== 9 || rows.some((row) => row.length !== 9)) {
    throw new Error('expected a 9×9 diagram');
  }
  const size = 9 as BoardSize;
  const intersections = rows.map((row) =>
    [...row].map((symbol): Stone => {
      if (symbol === '#') return 'black';
      if (symbol === 'O') return 'white';
      if (symbol === '.') return null;
      throw new Error(`unknown board symbol ${symbol}`);
    })
  );
  return { size, intersections };
}
