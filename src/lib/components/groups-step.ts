import type { Point } from '#lib/go/types';

export function groupCentroid(points: readonly Point[]): { x: number; y: number } {
  const n = points.length || 1;
  let sx = 0;
  let sy = 0;
  for (const p of points) {
    sx += p.x;
    sy += p.y;
  }
  return { x: sx / n, y: sy / n };
}

function band(value: number, size: number): 0 | 1 | 2 {
  const max = size - 1;
  const t1 = max / 3;
  const t2 = (2 * max) / 3;
  if (value < t1) return 0;
  if (value < t2) return 1;
  return 2;
}

export function regionName(centroid: { x: number; y: number }, boardSize: number): string {
  const rows = ['top', 'middle', 'bottom'] as const;
  const cols = ['left', 'centre', 'right'] as const;
  return `${rows[band(centroid.y, boardSize)]} ${cols[band(centroid.x, boardSize)]}`;
}

export function filterGroups<T extends { unsure: boolean }>(
  groups: readonly T[],
  filter: 'unsure' | 'all'
): T[] {
  return filter === 'all' ? [...groups] : groups.filter((g) => g.unsure);
}
