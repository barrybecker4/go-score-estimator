import type { Board, BoardSize, Point, Stone } from './types';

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
