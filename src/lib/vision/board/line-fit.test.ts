import { describe, expect, it } from 'vitest';
import { intersectLines, leastSquares, robustFit } from './line-fit';

describe('line fit', () => {
  it('fits a line with least squares', () => {
    expect(leastSquares([0, 1, 2], [1, 3, 5])).toEqual({ slope: 2, intercept: 1 });
  });

  it('returns null for parallel lines', () => {
    expect(intersectLines({ a: 1, b: 0, c: 1 }, { a: 1, b: 0, c: 2 })).toBeNull();
  });

  it('recovers a line despite a distant outlier', () => {
    const independent = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9];
    const dependent = independent.map((x) => 2 * x + 1);
    dependent[5] = 100;
    const fit = robustFit(independent, dependent);
    expect(fit).not.toBeNull();
    expect(fit!.slope).toBeCloseTo(2, 1);
    expect(fit!.intercept).toBeCloseTo(1, 1);
  });
});
