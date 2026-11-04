import { describe, expect, it } from 'vitest';
import { filterGroups, groupCentroid, regionName } from './groups-step';

describe('groupCentroid', () => {
  it('averages point coordinates', () => {
    expect(
      groupCentroid([
        { x: 0, y: 0 },
        { x: 2, y: 4 }
      ])
    ).toEqual({ x: 1, y: 2 });
  });
});

describe('regionName', () => {
  it('bins a 9x9 board into nine named regions with centre spelling', () => {
    expect(regionName({ x: 0, y: 0 }, 9)).toBe('top left');
    expect(regionName({ x: 4, y: 0 }, 9)).toBe('top centre');
    expect(regionName({ x: 8, y: 0 }, 9)).toBe('top right');
    expect(regionName({ x: 0, y: 4 }, 9)).toBe('middle left');
    expect(regionName({ x: 4, y: 4 }, 9)).toBe('middle centre');
    expect(regionName({ x: 8, y: 4 }, 9)).toBe('middle right');
    expect(regionName({ x: 0, y: 8 }, 9)).toBe('bottom left');
    expect(regionName({ x: 4, y: 8 }, 9)).toBe('bottom centre');
    expect(regionName({ x: 8, y: 8 }, 9)).toBe('bottom right');
  });
});

describe('filterGroups', () => {
  const groups = [
    { id: 'a', unsure: true },
    { id: 'b', unsure: false }
  ];

  it('keeps only unsure groups', () => {
    expect(filterGroups(groups, 'unsure').map((g) => g.id)).toEqual(['a']);
  });

  it('keeps all groups', () => {
    expect(filterGroups(groups, 'all').map((g) => g.id)).toEqual(['a', 'b']);
  });
});
