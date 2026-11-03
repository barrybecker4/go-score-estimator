import { getChain, pointKey } from '#lib/go/board';
import type { Board, GroupMark, Point } from '#lib/go/types';

export type BoardGroup = {
  id: string;
  points: Point[];
  status: 'alive' | 'dead';
  unsure: boolean;
};

export function parsePointKey(key: string): Point | null {
  const match = /^(\d+),(\d+)$/.exec(key);
  if (!match) return null;
  return { x: Number(match[1]), y: Number(match[2]) };
}

export function territoryLists(
  territory: Readonly<Record<string, 'black' | 'white'>>
): { black: Point[]; white: Point[] } {
  const black: Point[] = [];
  const white: Point[] = [];
  for (const [key, owner] of Object.entries(territory)) {
    const point = parsePointKey(key);
    if (!point) continue;
    if (owner === 'black') black.push(point);
    else white.push(point);
  }
  black.sort((a, b) => a.y - b.y || a.x - b.x);
  white.sort((a, b) => a.y - b.y || a.x - b.x);
  return { black, white };
}

export function groupsFromStatuses(
  board: Board,
  statuses: Readonly<Record<string, GroupMark>>
): BoardGroup[] {
  const seen = new Set<string>();
  const groups: BoardGroup[] = [];

  for (let y = 0; y < board.size; y += 1) {
    for (let x = 0; x < board.size; x += 1) {
      if (board.intersections[y][x] === null) continue;
      const startKey = pointKey({ x, y });
      if (seen.has(startKey)) continue;

      const points = getChain(board, { x, y });
      for (const point of points) seen.add(pointKey(point));

      let dead = false;
      let unsure = false;
      for (const point of points) {
        const mark = statuses[pointKey(point)];
        if (mark === 'dead' || mark === 'unsure-dead') dead = true;
        if (mark === 'unsure-alive' || mark === 'unsure-dead' || mark === 'ambiguous') {
          unsure = true;
        }
      }

      const id = points.map(pointKey).sort()[0]!;
      groups.push({ id, points, status: dead ? 'dead' : 'alive', unsure });
    }
  }

  return groups;
}
