import { comparePoints, getEmptyRegions } from './board';
import type { Board, GamePhase, Point } from './types';

/**
 * Default per-point |ownership| cutoff (middle game).
 * Deadstones empty-point values rarely exceed ~0.5; life/death stone cutoffs (~0.8) are too high.
 */
export const ownershipConfidenceThreshold = 0.25;
/** Early-game empty ownership is weaker; use a lower bar so influence can show. */
export const earlyOwnershipConfidenceThreshold = 0.18;
/** Contested-region mean |ownership| below this forces the whole region neutral. */
export const sekiMeanThreshold = 0.45;
/**
 * Seki veto only applies to small contested pockets (classic seki / local dame).
 * Large early-game empty seas stay eligible for per-point MC assignment.
 */
export const sekiMaxRegionSize = 8;

export function ownershipThresholdForPhase(phase: GamePhase): number {
  return phase === 'early' ? earlyOwnershipConfidenceThreshold : ownershipConfidenceThreshold;
}

export function hybridTerritoryFromOwnership(
  board: Board,
  ownership: number[][],
  confidenceThreshold: number = ownershipConfidenceThreshold
): {
  blackTerritory: Point[];
  whiteTerritory: Point[];
  neutral: Point[];
} {
  const blackTerritory: Point[] = [];
  const whiteTerritory: Point[] = [];
  const neutral: Point[] = [];

  for (const region of getEmptyRegions(board)) {
    const values = region.points.map((point) => ownership[point.y]?.[point.x]);
    const absMean =
      values.reduce((sum, value) => sum + Math.abs(value ?? 0), 0) / Math.max(values.length, 1);
    const contested = region.adjacentBlack && region.adjacentWhite;
    const sekiPocket =
      contested && region.points.length <= sekiMaxRegionSize && absMean < sekiMeanThreshold;

    if (sekiPocket) {
      neutral.push(...region.points);
      continue;
    }

    const remainder: Point[] = [];
    for (const point of region.points) {
      const value = ownership[point.y]?.[point.x] ?? 0;
      if (Math.abs(value) >= confidenceThreshold) {
        if (value > 0) blackTerritory.push(point);
        else whiteTerritory.push(point);
      } else {
        remainder.push(point);
      }
    }

    if (remainder.length === 0) continue;

    if (region.adjacentBlack && !region.adjacentWhite) blackTerritory.push(...remainder);
    else if (region.adjacentWhite && !region.adjacentBlack) whiteTerritory.push(...remainder);
    else neutral.push(...remainder);
  }

  blackTerritory.sort(comparePoints);
  whiteTerritory.sort(comparePoints);
  neutral.sort(comparePoints);
  return { blackTerritory, whiteTerritory, neutral };
}

export function isUsableOwnership(board: Board, ownership: number[][] | null | undefined): ownership is number[][] {
  if (!ownership || ownership.length !== board.size) return false;
  for (let y = 0; y < board.size; y += 1) {
    const row = ownership[y];
    if (!row || row.length !== board.size) return false;
    for (let x = 0; x < board.size; x += 1) {
      if (!Number.isFinite(row[x])) return false;
    }
  }
  return true;
}
