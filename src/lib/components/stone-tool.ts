import { updateStone } from '#lib/go/board';
import type { Board, Point, Stone } from '#lib/go/types';

export type StoneTool = 'black' | 'white' | 'erase';

/** Apply a place/erase tool. Returns null when the board would not change. */
export function applyStoneTool(board: Board, point: Point, tool: StoneTool): Board | null {
  const current = board.intersections[point.y][point.x];
  let next: Stone;

  if (tool === 'erase') {
    if (current === null) return null;
    next = null;
  } else if (current === tool) {
    next = null;
  } else {
    next = tool;
  }

  return updateStone(board, point, next);
}
