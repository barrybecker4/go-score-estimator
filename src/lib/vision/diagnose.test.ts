import type { BoardSize, Stone } from '#lib/go/types';
import { describe, expect, it } from 'vitest';
import { bestShift, diagnoseReading, formatDiagnosis, stoneCounts } from './diagnose';

function board(size: BoardSize, fill: Stone = null): Stone[][] {
  return Array.from({ length: size }, () => Array<Stone>(size).fill(fill));
}

describe('stoneCounts', () => {
  it('separates empty misses, stone misses, and color swaps', () => {
    const expected = board(9);
    const actual = board(9);
    expected[0][0] = 'black';
    expected[0][1] = 'white';
    expected[0][2] = null;
    actual[0][0] = null;
    actual[0][1] = 'black';
    actual[0][2] = 'white';

    expect(stoneCounts(actual, expected)).toMatchObject({
      total: 81,
      correct: 78,
      falsePositive: 1,
      falseNegative: 1,
      swap: 1
    });
  });
});

describe('bestShift', () => {
  it('calls a crowded one-column slide a grid shift', () => {
    const expected = board(9);
    for (let y = 0; y < 9; y += 1) {
      for (let x = 0; x < 9; x += 1) expected[y][x] = x < 4 ? 'black' : 'white';
    }
    const actual = board(9);
    for (let y = 0; y < 9; y += 1) {
      for (let x = 1; x < 9; x += 1) actual[y][x] = expected[y][x - 1];
    }

    const alignment = bestShift(actual, expected);

    expect(alignment.shifted).toBe(true);
    expect(alignment.chosen.shiftX).toBe(1);
    expect(alignment.chosen.shiftY).toBe(0);
    expect(alignment.chosen.accuracy).toBe(1);
  });

  it('keeps a few scattered misreads on the original grid', () => {
    const expected = board(9, 'black');
    const actual = board(9, 'black');
    actual[1][1] = 'white';
    actual[4][6] = null;
    actual[8][2] = 'white';

    expect(bestShift(actual, expected).shifted).toBe(false);
  });
});

describe('diagnoseReading', () => {
  it('stops before stone counts when the board was not found', () => {
    const diagnosis = diagnoseReading({
      name: 'missing',
      found: false,
      detectedSize: null,
      expectedSize: 9,
      actual: null,
      expected: board(9)
    });

    expect(diagnosis.grid).toBe('not-found');
    expect(diagnosis.sizeMatched).toBe(false);
    expect(diagnosis.counts).toBeNull();
  });

  it('reports a size miss without blaming the stones', () => {
    const diagnosis = diagnoseReading({
      name: 'wrong-size',
      found: true,
      detectedSize: 13,
      expectedSize: 19,
      actual: null,
      expected: board(19)
    });

    expect(diagnosis.grid).toBe('size-mismatch');
    expect(diagnosis.accuracy).toBeNull();
  });
});

describe('formatDiagnosis', () => {
  it('prints stage counts for the rows it was given', () => {
    const report = formatDiagnosis([
      diagnoseReading({
        name: 'clear',
        found: true,
        detectedSize: 9,
        expectedSize: 9,
        actual: board(9),
        expected: board(9)
      }),
      diagnoseReading({
        name: 'missing',
        found: false,
        detectedSize: null,
        expectedSize: 19,
        actual: null,
        expected: board(19)
      })
    ]);

    expect(report).toContain('clear');
    expect(report).toContain('aligned');
    expect(report).toContain('missing');
    expect(report).toContain('not-found');
    expect(report).toContain('found 1/2');
    expect(report).toContain('size 1/2');
    expect(report).toContain('mean end-to-end 100% (n=1)');
    expect(report).toContain('false positives 0');
    expect(report.startsWith('fixture')).toBe(true);
  });

  it('prefixes a section title when one is given', () => {
    const report = formatDiagnosis([], 'auto');
    expect(report.startsWith('auto\n')).toBe(true);
  });
});
