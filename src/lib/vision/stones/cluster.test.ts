import { describe, expect, it } from 'vitest';
import { clusterStones, type ClusterPoint } from './cluster';

function repeat(point: ClusterPoint, count: number): ClusterPoint[] {
  return Array.from({ length: count }, () => ({ ...point }));
}

describe('clusterStones', () => {
  it('labels dark, wood, and bright groups', () => {
    const labels = clusterStones([
      ...repeat({ deltaL: -40, deltaChroma: 4 }, 8),
      ...repeat({ deltaL: 0, deltaChroma: 1 }, 20),
      ...repeat({ deltaL: 30, deltaChroma: 10 }, 8)
    ]);

    expect(labels.slice(0, 8).every((label) => label.stone === 'black')).toBe(true);
    expect(labels.slice(8, 28).every((label) => label.stone === null)).toBe(true);
    expect(labels.slice(28).every((label) => label.stone === 'white')).toBe(true);
  });

  it('keeps a pale stone and leaves a same-color bright intersection empty', () => {
    const labels = clusterStones([
      ...repeat({ deltaL: 0, deltaChroma: 1 }, 24),
      ...repeat({ deltaL: 16, deltaChroma: 1 }, 4),
      ...repeat({ deltaL: 7, deltaChroma: 14 }, 4),
      ...repeat({ deltaL: 30, deltaChroma: 12 }, 6),
      ...repeat({ deltaL: -32, deltaChroma: 3 }, 6)
    ]);

    expect(labels.slice(0, 24).every((label) => label.stone === null)).toBe(true);
    expect(labels.slice(24, 28).every((label) => label.stone === null)).toBe(true);
    expect(labels.slice(28, 32).every((label) => label.stone === 'white')).toBe(true);
    expect(labels.slice(32, 38).every((label) => label.stone === 'white')).toBe(true);
    expect(labels.slice(38).every((label) => label.stone === 'black')).toBe(true);
  });

  it('keeps a dark green stone with the black stones', () => {
    const labels = clusterStones([
      ...repeat({ deltaL: 0, deltaChroma: 2 }, 20),
      ...repeat({ deltaL: -30, deltaChroma: 4 }, 6),
      ...repeat({ deltaL: -10, deltaChroma: 22 }, 4),
      ...repeat({ deltaL: 28, deltaChroma: 10 }, 6)
    ]);

    expect(labels.slice(20, 26).every((label) => label.stone === 'black')).toBe(true);
    expect(labels.slice(26, 30).every((label) => label.stone === 'black')).toBe(true);
    expect(labels.slice(30).every((label) => label.stone === 'white')).toBe(true);
  });

  it('collapses the missing white cluster on a black-only board', () => {
    const labels = clusterStones([
      ...repeat({ deltaL: 0, deltaChroma: 1 }, 24),
      ...repeat({ deltaL: -36, deltaChroma: 4 }, 8)
    ]);

    expect(labels.every((label) => label.stone !== 'white')).toBe(true);
    expect(labels.slice(0, 24).every((label) => label.stone === null)).toBe(true);
    expect(labels.slice(24).every((label) => label.stone === 'black')).toBe(true);
  });

  it('keeps one stone on an otherwise empty board', () => {
    const labels = clusterStones([
      ...repeat({ deltaL: 0, deltaChroma: 1 }, 20),
      { deltaL: 28, deltaChroma: 11 }
    ]);

    expect(labels.slice(0, 20).every((label) => label.stone === null)).toBe(true);
    expect(labels[20].stone).toBe('white');
  });

  it('keeps a pale paper stone with the white stones', () => {
    const labels = clusterStones([
      ...repeat({ deltaL: 0, deltaChroma: 1 }, 300),
      ...repeat({ deltaL: -75, deltaChroma: 4 }, 27),
      ...repeat({ deltaL: 9, deltaChroma: 3 }, 12),
      ...repeat({ deltaL: 16, deltaChroma: 6 }, 6)
    ]);

    expect(labels.slice(0, 300).every((label) => label.stone === null)).toBe(true);
    expect(labels.slice(300, 327).every((label) => label.stone === 'black')).toBe(true);
    expect(labels.slice(327).every((label) => label.stone === 'white')).toBe(true);
  });

  it('gives a point between two clusters less confidence than a point on one', () => {
    const labels = clusterStones([
      ...repeat({ deltaL: 0, deltaChroma: 1 }, 16),
      { deltaL: 15, deltaChroma: 6 },
      ...repeat({ deltaL: 30, deltaChroma: 12 }, 8)
    ]);

    expect(labels[16].confidence).toBeLessThan(0.72);
    expect(labels[17].confidence).toBeGreaterThan(0.72);
  });

  it('returns no labels for an empty board', () => {
    expect(clusterStones([])).toEqual([]);
  });

  it('calls every intersection empty when none leave the wood', () => {
    const labels = clusterStones(repeat({ deltaL: 1, deltaChroma: 1 }, 12));

    expect(labels.every((label) => label.stone === null)).toBe(true);
  });

  it('recovers pale high-chroma whites when the white seed collapsed', () => {
    const points = [];
    for (let i = 0; i < 30; i += 1) points.push({ deltaL: 0, deltaChroma: 0 });
    for (let i = 0; i < 25; i += 1) points.push({ deltaL: -45, deltaChroma: 35 });
    for (let i = 0; i < 20; i += 1) points.push({ deltaL: 3, deltaChroma: 35 });
    const labeled = clusterStones(points);
    const whites = labeled.filter((row) => row.stone === 'white').length;
    expect(whites).toBeGreaterThan(10);
  });
});
