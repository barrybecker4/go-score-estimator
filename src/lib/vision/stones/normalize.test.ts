import { describe, expect, it } from 'vitest';
import { deltaLPercentile, normalizeIntersections, type IntersectionReading } from './normalize';

const wood = { l: 70, a: 8, b: 28 };
const shadow = { l: 20, a: 2, b: 6 };
const shade = { l: 40, a: 8, b: 28 };
const sun = { l: 80, a: 8, b: 28 };

function cell(annulus: typeof wood, pockets: (typeof wood)[]): IntersectionReading {
  return { annulus, pockets };
}

describe('normalizeIntersections', () => {
  it('compares an intersection with the wood in adjacent cells', () => {
    const normalized = normalizeIntersections([[cell(wood, [shadow]), cell(wood, [wood, wood])]]);

    expect(normalized[0][0].wood.l).toBeGreaterThan(60);
    expect(normalized[0][0].deltaL).toBeCloseTo(0, 0);
  });

  it('drops a pocket that is much darker than the neighborhood wood', () => {
    const normalized = normalizeIntersections([[cell(wood, [shadow, wood])]]);

    expect(normalized[0][0].wood.l).toBeGreaterThan(60);
  });

  it('keeps a small lighting difference in the wood estimate', () => {
    const normalized = normalizeIntersections([
      [
        cell(wood, [
          { ...wood, l: 62 },
          { ...wood, l: 68 }
        ])
      ]
    ]);

    expect(normalized[0][0].wood.l).toBeGreaterThan(63);
    expect(normalized[0][0].wood.l).toBeLessThan(67);
  });

  it('measures a stone against the shade around it, not the sunny side of the board', () => {
    const white = { l: 55, a: 1, b: 2 };
    const normalized = normalizeIntersections([
      [
        cell(white, [shade, shade]),
        cell(shade, [shade, shade]),
        cell(sun, [sun, sun]),
        cell(sun, [sun, sun]),
        cell(sun, [sun, sun])
      ]
    ]);

    expect(normalized[0][0].wood.l).toBeLessThan(50);
    expect(normalized[0][0].deltaL).toBeGreaterThan(10);
  });

  it('measures chroma apart from lightness', () => {
    const green = { l: 70, a: -40, b: 8 };
    const normalized = normalizeIntersections([[cell(green, [wood, wood])]]);

    expect(normalized[0][0].deltaL).toBeCloseTo(0, 0);
    expect(normalized[0][0].deltaChroma).toBeGreaterThan(30);
  });

  it('treats an intersection with no pockets as matching itself', () => {
    const normalized = normalizeIntersections([[cell(wood, [])]]);

    expect(normalized[0][0].deltaL).toBeCloseTo(0, 0);
    expect(normalized[0][0].deltaChroma).toBeCloseTo(0, 0);
  });
});

describe('deltaLPercentile', () => {
  it('reports a rank in a list of contrasts for later cluster seeds', () => {
    const contrasts = [-40, -10, 0, 10, 30];

    expect(deltaLPercentile(contrasts, 0)).toBe(-40);
    expect(deltaLPercentile(contrasts, 0.5)).toBe(0);
    expect(deltaLPercentile(contrasts, 1)).toBe(30);
  });
});
