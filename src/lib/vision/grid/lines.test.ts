import { describe, expect, it } from 'vitest';
import { dominantSpacing, fitLines, peakNear, peaksNear, refineLines, spacingPeaks } from './lines';

function impulses(length: number, period: number, height = 10, phase = 0): Float64Array {
  const scores = new Float64Array(length);
  for (let index = phase; index < length; index += period) scores[index] = height;
  return scores;
}

describe('line spacing', () => {
  it('reads the period of a repeating ridge', () => {
    const spacing = dominantSpacing(impulses(160, 12));

    expect(spacing).not.toBeNull();
    expect(spacing!.spacing).toBeCloseTo(12, 0);
    expect(spacing!.quality).toBeGreaterThan(0.5);
    expect(spacing!.quality).toBeLessThanOrEqual(1);
  });

  it('returns no period for a flat profile or an empty one', () => {
    expect(dominantSpacing(new Float64Array(100).fill(4))).toBeNull();
    expect(dominantSpacing(new Float64Array(0))).toBeNull();
    expect(spacingPeaks(new Float64Array(80).fill(1))).toEqual([]);
  });

  it('prefers the shortest strong period when a harmonic correlates more', () => {
    const scores = new Float64Array(280);
    for (let index = 0; index < scores.length; index += 20) scores[index] = 20;
    for (let index = 10; index < scores.length; index += 20) scores[index] = 12;

    const peaks = spacingPeaks(scores);
    const fundamental = peaks.find((peak) => Math.abs(peak.spacing - 10) < 0.5);
    const harmonic = peaks.find((peak) => Math.abs(peak.spacing - 20) < 0.5);

    expect(fundamental).toBeDefined();
    expect(harmonic).toBeDefined();
    expect(harmonic!.quality).toBeGreaterThan(fundamental!.quality);
    expect(peaks.map((peak) => peak.spacing)).toEqual(
      [...peaks.map((peak) => peak.spacing)].sort((left, right) => left - right)
    );
    expect(dominantSpacing(scores)!.spacing).toBeCloseTo(fundamental!.spacing, 5);
  });

  it('finds a nearby period and ignores a target in an empty part of the profile', () => {
    const scores = impulses(220, 30);

    expect(peaksNear(scores, 31)[0]).toBeCloseTo(30, 0);
    expect(peakNear(scores, 31)).toBeCloseTo(30, 0);
    expect(peaksNear(scores, 10)).toEqual([]);
    expect(peakNear(scores, 10)).toBeNull();
    expect(peaksNear(new Float64Array(40), 12)).toEqual([]);
  });
});

describe('fitLines', () => {
  it('returns null when the comb cannot fit in the profile', () => {
    expect(fitLines(new Float64Array(30), 9, 10)).toBeNull();
    expect(fitLines(new Float64Array(0), 1, 10)).toBeNull();
  });

  it('keeps a centered comb ahead of a brighter comb shoved against the border', () => {
    const scores = new Float64Array(201);
    for (const index of [0, 10, 20, 30, 40]) scores[index] = 40;
    for (const index of [80, 90, 100, 110, 120]) scores[index] = 10;

    const fitted = fitLines(scores, 5, 10);

    expect(fitted).not.toBeNull();
    expect(Math.abs(fitted!.offset - 80)).toBeLessThan(1);
    expect(fitted!.score).toBeGreaterThan(1);
  });

  it('gives a comb a higher score when a line sits a pixel off the exact spacing', () => {
    const scores = new Float64Array(50);
    for (const index of [0, 10, 21, 30, 40]) scores[index] = 10;

    const tight = fitLines(scores, 5, 10, 0);
    const slack = fitLines(scores, 5, 10, 0.2);

    expect(tight).not.toBeNull();
    expect(slack).not.toBeNull();
    expect(slack!.score).toBeGreaterThan(tight!.score);
  });

  it('reports a zero score when the profile has no ridges', () => {
    const fitted = fitLines(new Float64Array(80), 5, 10);

    expect(fitted).not.toBeNull();
    expect(fitted!.score).toBe(0);
  });
});

describe('refineLines', () => {
  it('slides an even comb onto ridges one pixel away', () => {
    const scores = new Float64Array(60);
    for (const index of [1, 11, 21, 31, 41]) scores[index] = 8;

    const refined = refineLines(scores, 0, 5, 10);

    expect(refined[0]).toBeCloseTo(1, 5);
    expect(refined[1] - refined[0]).toBeCloseTo(10, 5);
    expect(refined).toHaveLength(5);
  });

  it('follows a slightly wider spacing when enough ridges agree', () => {
    const scores = new Float64Array(130);
    for (const index of [0, 22, 44, 66]) scores[index] = 10;

    const refined = refineLines(scores, 0, 6, 20);

    expect(refined[0]).toBeCloseTo(0, 0);
    expect(refined[1] - refined[0]).toBeCloseTo(22, 0);
  });

  it('keeps the even comb when too few ridges are visible', () => {
    const scores = new Float64Array(80);
    scores[0] = 10;
    scores[40] = 10;

    expect(refineLines(scores, 0, 5, 10)).toEqual([0, 10, 20, 30, 40]);
    expect(refineLines(new Float64Array(0), 0, 4, 10)).toEqual([0, 10, 20, 30]);
  });
});
