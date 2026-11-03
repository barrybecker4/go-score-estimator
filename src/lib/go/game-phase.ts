import { getEmptyRegions } from './board';
import type { Board, GamePhase } from './types';

/** Occupied fraction at or above this (with low dame pressure) counts as late. */
export const lateDensityThreshold = 0.55;
/** Contested empty share at or below this (with high density) counts as late. */
export const lateDamePressureThreshold = 0.12;
/** Occupied fraction below this counts as early. */
export const earlyDensityThreshold = 0.35;

export function classifyGamePhase(board: Board): GamePhase {
  const area = board.size * board.size;
  let occupied = 0;
  for (const row of board.intersections) {
    for (const stone of row) {
      if (stone !== null) occupied += 1;
    }
  }

  const density = occupied / area;
  const emptyPoints = area - occupied;
  let contestedEmptyPoints = 0;

  for (const region of getEmptyRegions(board)) {
    if (region.adjacentBlack && region.adjacentWhite) {
      contestedEmptyPoints += region.points.length;
    }
  }

  const damePressure = contestedEmptyPoints / Math.max(emptyPoints, 1);

  if (density >= lateDensityThreshold && damePressure <= lateDamePressureThreshold) {
    return 'late';
  }
  if (density < earlyDensityThreshold) return 'early';
  return 'middle';
}
