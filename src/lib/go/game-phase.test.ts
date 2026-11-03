import { describe, expect, it } from 'vitest';
import { classifyGamePhase } from './game-phase';
import type { Board, BoardSize, Stone } from './types';

describe('classifyGamePhase', () => {
  it('classifies a sparse board as early', () => {
    const board = fromDiagram(`
      #O.......
      .........
      .........
      .........
      .........
      .........
      .........
      .........
      .........
    `);

    expect(classifyGamePhase(board)).toBe('early');
  });

  it('classifies a dense board with little dame as late', () => {
    // 5×5 solid black block in the corner of a 9×9 leaves a large single-color
    // empty region; fill most of the board with one color so density is high
    // and contested empties are scarce.
    const board = fillMostlyEnclosed();

    expect(classifyGamePhase(board)).toBe('late');
  });

  it('keeps a crowded board with large contested empties out of late', () => {
    // Black and white walls with a shared empty corridor between them.
    const board = fromDiagram(`
      #########
      #########
      #########
      .........
      OOOOOOOOO
      OOOOOOOOO
      OOOOOOOOO
      OOOOOOOOO
      OOOOOOOOO
    `);

    const phase = classifyGamePhase(board);
    expect(phase).not.toBe('late');
    expect(['early', 'middle']).toContain(phase);
  });
});

function fillMostlyEnclosed(): Board {
  const size = 9 as BoardSize;
  const intersections: Stone[][] = Array.from({ length: size }, () =>
    Array.from({ length: size }, () => 'black' as Stone)
  );
  // Small white eye in the corner — enclosed by black, not contested.
  intersections[0][0] = null;
  intersections[0][1] = 'white';
  intersections[1][0] = 'white';
  intersections[1][1] = 'white';
  // One black-only empty pocket.
  intersections[7][7] = null;
  return { size, intersections };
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
