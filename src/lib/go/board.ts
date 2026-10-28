import type { Board, BoardSize, Point, Stone } from './types';

export type EmptyRegion = {
  points: Point[];
  adjacentBlack: boolean;
  adjacentWhite: boolean;
};

const neighborOffsets = [
  { x: 1, y: 0 },
  { x: -1, y: 0 },
  { x: 0, y: -1 },
  { x: 0, y: 1 }
];

export function createBoard(size: BoardSize): Board {
  return {
    size,
    intersections: Array.from({ length: size }, () => Array<Stone>(size).fill(null))
  };
}

function assertPointInBounds(board: Board, point: Point): void {
  const valid =
    Number.isInteger(point.x) &&
    Number.isInteger(point.y) &&
    point.x >= 0 &&
    point.y >= 0 &&
    point.x < board.size &&
    point.y < board.size;

  if (!valid) {
    throw new RangeError(
      `Point (${point.x}, ${point.y}) is outside a ${board.size}×${board.size} board`
    );
  }
}

export function updateStone(board: Board, point: Point, stone: Stone): Board {
  assertPointInBounds(board, point);

  const intersections = board.intersections.slice();
  intersections[point.y] = board.intersections[point.y].slice();
  intersections[point.y][point.x] = stone;

  return { ...board, intersections };
}

export function cycleStone(board: Board, point: Point): Board {
  assertPointInBounds(board, point);

  const current = board.intersections[point.y][point.x];
  const next: Stone = current === null ? 'black' : current === 'black' ? 'white' : null;

  return updateStone(board, point, next);
}

export function selectBoardSize(board: Board, size: BoardSize): Board {
  return board.size === size ? board : createBoard(size);
}

export function neighbors(board: Board, point: Point): Point[] {
  assertPointInBounds(board, point);

  return neighborOffsets
    .map((offset) => ({ x: point.x + offset.x, y: point.y + offset.y }))
    .filter((candidate) => inBounds(board, candidate));
}

export function getChain(board: Board, start: Point): Point[] {
  assertPointInBounds(board, start);
  const color = board.intersections[start.y][start.x];
  if (color === null) return [];

  return flood(board, start, (stone) => stone === color);
}

export function getLiberties(board: Board, start: Point): Point[] {
  const liberties = new Map<string, Point>();

  for (const point of getChain(board, start)) {
    for (const neighbor of neighbors(board, point)) {
      if (board.intersections[neighbor.y][neighbor.x] === null) {
        liberties.set(pointKey(neighbor), neighbor);
      }
    }
  }

  return [...liberties.values()].sort(comparePoints);
}

export function getEmptyRegions(board: Board): EmptyRegion[] {
  const seen = new Set<string>();
  const regions: EmptyRegion[] = [];

  for (let y = 0; y < board.size; y += 1) {
    for (let x = 0; x < board.size; x += 1) {
      const start = { x, y };
      if (board.intersections[y][x] !== null || seen.has(pointKey(start))) continue;

      const points = flood(board, start, (stone) => stone === null);
      let adjacentBlack = false;
      let adjacentWhite = false;

      for (const point of points) {
        seen.add(pointKey(point));
        for (const neighbor of neighbors(board, point)) {
          const stone = board.intersections[neighbor.y][neighbor.x];
          if (stone === 'black') adjacentBlack = true;
          if (stone === 'white') adjacentWhite = true;
        }
      }

      regions.push({ points, adjacentBlack, adjacentWhite });
    }
  }

  return regions;
}

function flood(board: Board, start: Point, matches: (stone: Stone) => boolean): Point[] {
  const stack = [start];
  const seen = new Set<string>();
  const points: Point[] = [];

  while (stack.length > 0) {
    const point = stack.pop();
    if (!point) break;

    const key = pointKey(point);
    if (seen.has(key)) continue;
    seen.add(key);
    if (!matches(board.intersections[point.y][point.x])) continue;

    points.push(point);
    stack.push(...neighbors(board, point));
  }

  return points.sort(comparePoints);
}

function inBounds(board: Board, point: Point): boolean {
  return point.x >= 0 && point.y >= 0 && point.x < board.size && point.y < board.size;
}

export function pointKey(point: Point): string {
  return `${point.x},${point.y}`;
}

export function comparePoints(a: Point, b: Point): number {
  return a.y - b.y || a.x - b.x;
}
