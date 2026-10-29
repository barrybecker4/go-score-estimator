import { describe, expect, it } from 'vitest';
import { intersectLines, leastSquares, robustFit } from './line-fit';

describe('line fit', () => {
  it('fits a line with least squares', () => {
    expect(leastSquares([0, 1, 2], [1, 3, 5])).toEqual({ slope: 2, intercept: 1 });
    expect(leastSquares([0, 2, 4], [5, 1, -3])).toEqual({ slope: -2, intercept: 5 });
    expect(leastSquares([0, 5, 9], [4, 4, 4])).toEqual({ slope: 0, intercept: 4 });
  });

  it('returns null when a line is underdetermined or vertical', () => {
    expect(leastSquares([], [])).toBeNull();
    expect(leastSquares([3], [4])).toBeNull();
    expect(leastSquares([2, 2, 2], [0, 1, 4])).toBeNull();
    expect(robustFit([], [])).toBeNull();
    expect(robustFit([0, 1, 2, 3, 4], [0, 1, 2, 3, 4])).toBeNull();
  });

  it('intersects crossing lines and rejects parallel ones', () => {
    expect(intersectLines({ a: 1, b: 0, c: 2 }, { a: 0, b: 1, c: 5 })).toEqual({ x: 2, y: 5 });
    expect(intersectLines({ a: 2, b: -1, c: -1 }, { a: -1, b: -1, c: -7 })).toEqual({
      x: 2,
      y: 5
    });
    expect(intersectLines({ a: 1, b: 0, c: 1 }, { a: 1, b: 0, c: 2 })).toBeNull();
    expect(intersectLines({ a: 1, b: 0, c: 0 }, { a: 1, b: 1e-7, c: 0 })).toBeNull();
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

  it('rejects samples that never share a line', () => {
    const independent = [0, 1, 2, 3, 4, 5, 6, 7];
    const split = independent.map((x, index) => (index < 3 ? 0 : 100));
    const mostlyOutliers = independent.map((x) => x);
    mostlyOutliers[0] = 40;
    mostlyOutliers[1] = -40;
    mostlyOutliers[2] = 80;

    expect(robustFit(independent, split)).toBeNull();
    expect(robustFit(independent, mostlyOutliers)).toBeNull();
  });

  it('keeps a line when only a minority of samples disagree', () => {
    const independent = [0, 1, 2, 3, 4, 5, 6, 7];
    const dependent = independent.map((x) => x);
    dependent[0] = 50;
    dependent[1] = -50;

    expect(robustFit(independent, dependent)).toEqual({ slope: 1, intercept: 0 });
  });
});
