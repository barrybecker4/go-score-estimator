import type { Board, BoardSize, Point, Stone } from './types';

export function createBoard(size: BoardSize): Board {
  return {
    size,
    intersections: Array.from({ length: size }, () => Array<Stone>(size).fill(null))
  };
}

export function updateStone(board: Board, point: Point, stone: Stone): Board {
  const intersections = board.intersections.slice();
  intersections[point.y] = board.intersections[point.y].slice();
  intersections[point.y][point.x] = stone;

  return { ...board, intersections };
}

export function cycleStone(board: Board, point: Point): Board {
  const current = board.intersections[point.y][point.x];
  const next: Stone = current === null ? 'black' : current === 'black' ? 'white' : null;

  return updateStone(board, point, next);
}
