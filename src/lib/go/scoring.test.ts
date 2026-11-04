import { describe, expect, it } from 'vitest';
import { createBoard, updateStone } from './board';
import { removeDeadStones, scorePosition } from './scoring';
import type { Board, BoardSize, Point, ScoreResult, Stone } from './types';

describe('removeDeadStones', () => {
  it('removes each dead stone once and preserves the original board', () => {
    const board = embed(`
      #####
      #O###
      #####
      #####
      #####
    `);
    const dead = { x: 1, y: 1 };
    const result = removeDeadStones(board, [dead, dead, { x: 8, y: 8 }]);

    expect(board.intersections[1][1]).toBe('white');
    expect(result.board.intersections[1][1]).toBeNull();
    expect(result.board.intersections[0][0]).toBe('black');
    expect(result.removed).toEqual({ black: 0, white: 1 });
  });
});

describe('scorePosition', () => {
  it('counts a 5×5 black eye as black territory under both rules', () => {
    const board = embed(`
      #####
      #.###
      #####
      #####
      #####
    `);

    const chinese = scorePosition(board, { ruleset: 'chinese', komi: 7.5 });
    const japanese = scorePosition(board, { ruleset: 'japanese', komi: 0.5 });

    expect(chinese.black).toEqual({ stones: 24, territory: 57, prisoners: 0, total: 81 });
    expect(chinese.white).toEqual({
      stones: 0,
      territory: 0,
      prisoners: 0,
      komi: 7.5,
      total: 7.5
    });
    expect(chinese.neutral).toEqual([]);
    expect(chinese.winner).toBe('black');
    expect(chinese.margin).toBe(73.5);

    expect(japanese.black).toEqual({ stones: 24, territory: 57, prisoners: 0, total: 57 });
    expect(japanese.white).toEqual({
      stones: 0,
      territory: 0,
      prisoners: 0,
      komi: 0.5,
      total: 0.5
    });
    expect(japanese.winner).toBe('black');
    expect(japanese.margin).toBe(56.5);
  });

  it('scores a shared black-white boundary as dame', () => {
    const board = embed(`
      #O...
      .....
      .....
      .....
      .....
    `);
    const result = scorePosition(board, { ruleset: 'chinese', komi: 7.5 });

    expect(result.black.territory).toBe(0);
    expect(result.white.territory).toBe(0);
    expect(result.neutral).toHaveLength(79);
    expect(result.black.total).toBe(1);
    expect(result.white.total).toBe(8.5);
    expect(result.winner).toBe('white');
    expect(result.margin).toBe(7.5);
  });

  it('leaves seki liberties neutral and does not award them to either player', () => {
    const board = embed(`
      ##OO#
      #..O#
      ##OO#
      #####
      #####
    `);
    const result = scorePosition(board, { ruleset: 'japanese', komi: 6.5 });

    expect(result.neutral).toEqual([
      { x: 1, y: 1 },
      { x: 2, y: 1 }
    ]);
    expect(result.black.territory).toBe(56);
    expect(result.white.territory).toBe(0);
    expect(result.black.stones).toBe(18);
    expect(result.white.stones).toBe(5);
    expect(result.black.total).toBe(56);
    expect(result.white.total).toBe(6.5);
  });

  it('counts a removed dead chain once under Chinese and Japanese rules', () => {
    const board = embed(`
      #####
      #O###
      #####
      #####
      #####
    `);
    const dead = [{ x: 1, y: 1 }];
    const captured = { black: 4, white: 2 };
    const chinese = scorePosition(board, {
      ruleset: 'chinese',
      komi: 7.5,
      deadPoints: dead,
      captured
    });
    const japanese = scorePosition(board, {
      ruleset: 'japanese',
      komi: 7.5,
      deadPoints: dead,
      captured
    });

    expect(chinese.black).toEqual({ stones: 24, territory: 57, prisoners: 0, total: 81 });
    expect(chinese.white.stones).toBe(0);
    expect(chinese.white.prisoners).toBe(0);
    expect(chinese.white.total).toBe(7.5);

    expect(japanese.black).toEqual({ stones: 24, territory: 57, prisoners: 3, total: 60 });
    expect(japanese.white).toEqual({
      stones: 0,
      territory: 0,
      prisoners: 4,
      komi: 7.5,
      total: 11.5
    });
    expect(japanese.black.total).toBe(japanese.black.territory + japanese.black.prisoners);
    expect(japanese.white.total).toBe(
      japanese.white.territory + japanese.white.prisoners + japanese.white.komi
    );
    expect(accountedPoints(board, dead, chinese)).toBe(81);
    expect(accountedPoints(board, dead, japanese)).toBe(81);
  });

  it('exposes black and white territory as point lists matching the counts', () => {
    const board = embed(`
      #####
      #.###
      #####
      #####
      #####
    `);
    const result = scorePosition(board, { ruleset: 'japanese', komi: 0.5 });

    expect(result.blackTerritory).toHaveLength(result.black.territory);
    expect(result.whiteTerritory).toHaveLength(result.white.territory);
    expect(result.blackTerritory).toContainEqual({ x: 1, y: 1 });
    expect(result.neutral).toEqual([]);
    for (const point of result.blackTerritory) {
      expect(result.whiteTerritory).not.toContainEqual(point);
      expect(result.neutral).not.toContainEqual(point);
    }
  });

  it('matches the screenshot Japanese totals (25/8 territory, 13/25 dead, komi 6.5)', () => {
    const { board, deadPoints } = screenshotScoreFixture();
    const japanese = scorePosition(board, {
      ruleset: 'japanese',
      komi: 6.5,
      deadPoints,
      captured: { black: 0, white: 0 }
    });

    expect(japanese.black.territory).toBe(25);
    expect(japanese.white.territory).toBe(8);
    expect(japanese.black.prisoners).toBe(25);
    expect(japanese.white.prisoners).toBe(13);
    expect(japanese.black.total).toBe(50);
    expect(japanese.white.total).toBe(27.5);
    expect(japanese.margin).toBe(22.5);
    expect(japanese.winner).toBe('black');

    const chinese = scorePosition(board, {
      ruleset: 'chinese',
      komi: 6.5,
      deadPoints,
      captured: { black: 0, white: 0 }
    });
    expect(chinese.black.total).toBe(chinese.black.stones + chinese.black.territory);
    expect(chinese.white.total).toBe(chinese.white.stones + chinese.white.territory + 6.5);
    expect(chinese.black.prisoners).toBe(0);
    expect(chinese.white.prisoners).toBe(0);
  });

  it('puts removed dead points into the capturing player territory list', () => {
    const board = embed(`
      #####
      #O###
      #####
      #####
      #####
    `);
    const result = scorePosition(board, {
      ruleset: 'japanese',
      komi: 6.5,
      deadPoints: [{ x: 1, y: 1 }]
    });

    expect(result.blackTerritory).toContainEqual({ x: 1, y: 1 });
    expect(result.whiteTerritory).toEqual([]);
    expect(result.neutral).toEqual([]);
    expect(result.black.territory).toBe(result.blackTerritory.length);
  });

  it('keeps dame out of both territory point lists', () => {
    const board = embed(`
      ##OO#
      #..O#
      ##OO#
      #####
      #####
    `);
    const result = scorePosition(board, { ruleset: 'japanese', komi: 6.5 });
    const dame = [
      { x: 1, y: 1 },
      { x: 2, y: 1 }
    ];

    expect(result.neutral).toEqual(dame);
    for (const point of dame) {
      expect(result.blackTerritory).not.toContainEqual(point);
      expect(result.whiteTerritory).not.toContainEqual(point);
    }
    expect(result.black.territory).toBe(result.blackTerritory.length);
    expect(result.white.territory).toBe(result.whiteTerritory.length);
  });

  it('scores an empty board as a komi tie-break', () => {
    const board = embed(`
      .....
      .....
      .....
      .....
      .....
    `);
    const tied = scorePosition(board, { ruleset: 'chinese', komi: 0 });
    const komi = scorePosition(board, {
      ruleset: 'japanese',
      komi: 0.5,
      captured: { black: 3, white: 2 }
    });

    expect(tied.neutral).toHaveLength(81);
    expect(tied.winner).toBe('tie');
    expect(tied.margin).toBe(0);
    expect(komi.black.total).toBe(2);
    expect(komi.white.total).toBe(3.5);
    expect(komi.winner).toBe('white');
    expect(komi.margin).toBe(1.5);
  });

  it('counts a sealed right-edge corridor behind a black wall as black territory', () => {
    // Black wall on the 8th line fully seals the 9th-line empties from white.
    const board = fromDiagram(`
      ########.
      ########.
      ##OOOO##.
      ##O..O##.
      ##OOOO##.
      ########.
      ########.
      ########.
      ########.
    `);
    const result = scorePosition(board, { ruleset: 'japanese', komi: 6.5 });
    const edge = result.blackTerritory.filter((point) => point.x === 8);

    expect(edge).toEqual([
      { x: 8, y: 0 },
      { x: 8, y: 1 },
      { x: 8, y: 2 },
      { x: 8, y: 3 },
      { x: 8, y: 4 },
      { x: 8, y: 5 },
      { x: 8, y: 6 },
      { x: 8, y: 7 },
      { x: 8, y: 8 }
    ]);
    expect(result.neutral.filter((point) => point.x === 8)).toEqual([]);
  });

  it('leaves a right-edge corridor dame when living white still touches it', () => {
    // Same black wall, but living white sits on the edge and shares the corridor.
    // Japanese territory requires a single-color enclosure; shared empties are dame.
    const board = fromDiagram(`
      ########O
      ########.
      ##OOOO##.
      ##O..O##.
      ##OOOO##.
      ########.
      ########O
      ########.
      ########.
    `);
    const withLiving = scorePosition(board, { ruleset: 'japanese', komi: 6.5 });
    const edgeEmpties = [
      { x: 8, y: 1 },
      { x: 8, y: 2 },
      { x: 8, y: 3 },
      { x: 8, y: 4 },
      { x: 8, y: 5 },
      { x: 8, y: 7 },
      { x: 8, y: 8 }
    ];

    for (const point of edgeEmpties) {
      expect(withLiving.neutral).toContainEqual(point);
      expect(withLiving.blackTerritory).not.toContainEqual(point);
    }

    const withDead = scorePosition(board, {
      ruleset: 'japanese',
      komi: 6.5,
      deadPoints: [
        { x: 8, y: 0 },
        { x: 8, y: 6 }
      ]
    });

    for (const point of [...edgeEmpties, { x: 8, y: 0 }, { x: 8, y: 6 }]) {
      expect(withDead.blackTerritory).toContainEqual(point);
      expect(withDead.neutral).not.toContainEqual(point);
    }
  });

  it('marks the whole connected edge strip dame when white leaks around a black wall', () => {
    // White lives to the left of a black wall but touches the edge corridor through a top gap.
    // Flood-fill then treats the entire connected strip as dame — including points that look
    // “safely” behind the wall further down.
    const board = fromDiagram(`
      ......OO.
      ......O..
      ......O#.
      ......O#.
      ......O#.
      ......O#.
      ......O#.
      ......##.
      .........
    `);
    const result = scorePosition(board, { ruleset: 'japanese', komi: 6.5 });
    const edgeStrip = [1, 2, 3, 4, 5, 6].map((y) => ({ x: 8, y }));

    for (const point of edgeStrip) {
      expect(result.neutral).toContainEqual(point);
      expect(result.blackTerritory).not.toContainEqual(point);
    }
  });

  it('uses flood-fill and marks estimated false when ownership is omitted', () => {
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
    const result = scorePosition(board, { ruleset: 'japanese', komi: 6.5 });

    expect(result.estimated).toBe(false);
    expect(result.phase).toBe('early');
    expect(result.blackTerritory).toContainEqual({ x: 1, y: 1 });
  });

  it('uses hybrid territory and marks estimated true for early boards with ownership', () => {
    const board = fromDiagram(`
      #.O######
      #.O######
      #.O######
      #########
      .........
      .........
      .........
      .........
      .........
    `);
    const ownership = Array.from({ length: 9 }, () => Array.from({ length: 9 }, () => 0));
    ownership[0][1] = 0.85;
    ownership[1][1] = 0.8;
    ownership[2][1] = 0.75;

    const result = scorePosition(board, {
      ruleset: 'japanese',
      komi: 6.5,
      ownership
    });

    expect(result.phase).not.toBe('late');
    expect(result.estimated).toBe(true);
    expect(result.blackTerritory).toEqual(
      expect.arrayContaining([
        { x: 1, y: 0 },
        { x: 1, y: 1 },
        { x: 1, y: 2 }
      ])
    );
  });

  it('falls back to flood-fill when ownership dimensions do not match the board', () => {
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
    const result = scorePosition(board, {
      ruleset: 'japanese',
      komi: 6.5,
      ownership: [[0.9]]
    });

    expect(result.estimated).toBe(false);
    expect(result.blackTerritory).toContainEqual({ x: 1, y: 1 });
  });
});

/** 25 dead white in a black eye, 8 dead black in a white eye, 5 dead black in dame. */
function screenshotScoreFixture(): { board: Board; deadPoints: Point[] } {
  let board = createBoard(19);
  const deadPoints: Point[] = [];

  for (let y = 0; y < 19; y += 1) {
    for (let x = 0; x < 19; x += 1) {
      board = updateStone(board, { x, y }, 'black');
    }
  }

  // 5×5 white stones → 25 black territory + 25 black prisoners after removal.
  for (let y = 2; y <= 6; y += 1) {
    for (let x = 2; x <= 6; x += 1) {
      board = updateStone(board, { x, y }, 'white');
      deadPoints.push({ x, y });
    }
  }

  // White collar (10..15 × 10..13) with 2×4 dead black interior (11..14 × 11..12).
  for (let y = 10; y <= 13; y += 1) {
    for (let x = 10; x <= 15; x += 1) {
      board = updateStone(board, { x, y }, 'white');
    }
  }
  for (let y = 11; y <= 12; y += 1) {
    for (let x = 11; x <= 14; x += 1) {
      board = updateStone(board, { x, y }, 'black');
      deadPoints.push({ x, y });
    }
  }

  // 5 dead black between black (x=7) and white (x=9) → dame after removal.
  for (let i = 0; i < 5; i += 1) {
    const y = 2 + i;
    board = updateStone(board, { x: 9, y }, 'white');
    board = updateStone(board, { x: 8, y }, 'black');
    deadPoints.push({ x: 8, y });
  }

  return { board, deadPoints };
}

function embed(diagram: string): Board {
  const pattern = diagram
    .trim()
    .split('\n')
    .map((row) => row.trim());
  if (pattern.length !== 5 || pattern.some((row) => row.length !== 5)) {
    throw new Error('expected a 5×5 diagram');
  }

  const rows = [...pattern.map((row) => `${row}....`), ...'....'.split('').map(() => '.........')];
  return boardFromRows(rows);
}

function fromDiagram(diagram: string): Board {
  const rows = diagram
    .trim()
    .split('\n')
    .map((row) => row.trim());
  if (rows.length !== 9 || rows.some((row) => row.length !== 9)) {
    throw new Error('expected a 9×9 diagram');
  }
  return boardFromRows(rows);
}

function boardFromRows(rows: string[]): Board {
  const size = rows.length as BoardSize;
  const intersections = rows.map((row) => [...row].map(stoneFromSymbol));
  return { size, intersections };
}

function stoneFromSymbol(symbol: string): Stone {
  if (symbol === '#') return 'black';
  if (symbol === 'O') return 'white';
  if (symbol === '.') return null;
  throw new Error(`unknown board symbol ${symbol}`);
}

function accountedPoints(board: Board, deadPoints: Point[], result: ScoreResult): number {
  const { board: cleaned, removed } = removeDeadStones(board, deadPoints);
  const stoneCount = cleaned.intersections.flat().filter((stone) => stone !== null).length;
  const originalStones = board.intersections.flat().filter((stone) => stone !== null).length;

  expect(removed.black + removed.white).toBe(deadPoints.length);
  expect(result.black.stones + result.white.stones).toBe(stoneCount);
  expect(stoneCount + removed.black + removed.white).toBe(originalStones);
  expect(result.black.territory + result.white.territory + result.neutral.length).toBe(
    cleaned.size * cleaned.size - stoneCount
  );

  return (
    result.black.stones +
    result.white.stones +
    result.black.territory +
    result.white.territory +
    result.neutral.length
  );
}
