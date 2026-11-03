import { comparePoints, getEmptyRegions, pointKey, updateStone } from './board';
import { classifyGamePhase } from './game-phase';
import {
  hybridTerritoryFromOwnership,
  isUsableOwnership,
  ownershipThresholdForPhase
} from './hybrid-territory';
import type { Board, CapturedStones, Point, ScoreOptions, ScoreResult, Stone } from './types';

export function removeDeadStones(
  board: Board,
  deadPoints: Point[]
): { board: Board; removed: CapturedStones } {
  const removed: CapturedStones = { black: 0, white: 0 };
  const seen = new Set<string>();
  let next = board;

  for (const point of deadPoints) {
    const key = pointKey(point);
    if (seen.has(key)) continue;
    seen.add(key);

    if (
      !Number.isInteger(point.x) ||
      !Number.isInteger(point.y) ||
      point.x < 0 ||
      point.y < 0 ||
      point.x >= next.size ||
      point.y >= next.size
    ) {
      throw new RangeError(
        `Point (${point.x}, ${point.y}) is outside a ${next.size}×${next.size} board`
      );
    }

    const stone = next.intersections[point.y][point.x];
    if (stone === null) continue;

    removed[stone] += 1;
    next = updateStone(next, point, null);
  }

  return { board: next, removed };
}

export function scorePosition(board: Board, options: ScoreOptions): ScoreResult {
  const captured = options.captured ?? { black: 0, white: 0 };
  const deadPoints = options.deadPoints ?? [];
  const { board: liveBoard, removed } = removeDeadStones(board, deadPoints);
  const phase = classifyGamePhase(liveBoard);
  const ownership = ownershipForLiveEmpties(options.ownership, deadPoints);
  const useHybrid = phase !== 'late' && isUsableOwnership(liveBoard, ownership);
  const { blackTerritory, whiteTerritory, neutral } = useHybrid
    ? hybridTerritoryFromOwnership(liveBoard, ownership, ownershipThresholdForPhase(phase))
    : countTerritory(liveBoard);

  const blackStones = countStones(liveBoard, 'black');
  const whiteStones = countStones(liveBoard, 'white');
  const blackPrisoners = options.ruleset === 'japanese' ? captured.white + removed.white : 0;
  const whitePrisoners = options.ruleset === 'japanese' ? captured.black + removed.black : 0;
  const blackTotal = playerTotal({
    ruleset: options.ruleset,
    stones: blackStones,
    territory: blackTerritory.length,
    prisoners: blackPrisoners
  });
  const whiteTotal =
    playerTotal({
      ruleset: options.ruleset,
      stones: whiteStones,
      territory: whiteTerritory.length,
      prisoners: whitePrisoners
    }) + options.komi;
  const margin = Math.abs(blackTotal - whiteTotal);

  return {
    black: {
      stones: blackStones,
      territory: blackTerritory.length,
      prisoners: blackPrisoners,
      total: blackTotal
    },
    white: {
      stones: whiteStones,
      territory: whiteTerritory.length,
      prisoners: whitePrisoners,
      komi: options.komi,
      total: whiteTotal
    },
    blackTerritory,
    whiteTerritory,
    neutral,
    winner: blackTotal === whiteTotal ? 'tie' : blackTotal > whiteTotal ? 'black' : 'white',
    margin,
    phase,
    estimated: useHybrid
  };
}

/** Drop ownership on removed dead stones so enclosure claims those empties. */
function ownershipForLiveEmpties(
  ownership: number[][] | null | undefined,
  deadPoints: Point[]
): number[][] | null | undefined {
  if (!ownership || deadPoints.length === 0) return ownership;
  const next = ownership.map((row) => row.slice());
  for (const point of deadPoints) {
    if (next[point.y]) next[point.y][point.x] = 0;
  }
  return next;
}

function countTerritory(board: Board): {
  blackTerritory: Point[];
  whiteTerritory: Point[];
  neutral: Point[];
} {
  const blackTerritory: Point[] = [];
  const whiteTerritory: Point[] = [];
  const neutral: Point[] = [];

  for (const region of getEmptyRegions(board)) {
    if (region.adjacentBlack && !region.adjacentWhite) blackTerritory.push(...region.points);
    else if (region.adjacentWhite && !region.adjacentBlack) whiteTerritory.push(...region.points);
    else neutral.push(...region.points);
  }
  blackTerritory.sort(comparePoints);
  whiteTerritory.sort(comparePoints);
  neutral.sort(comparePoints);
  return { blackTerritory, whiteTerritory, neutral };
}

function playerTotal(parts: {
  ruleset: ScoreOptions['ruleset'];
  stones: number;
  territory: number;
  prisoners: number;
}): number {
  return parts.ruleset === 'chinese'
    ? parts.stones + parts.territory + parts.prisoners
    : parts.territory + parts.prisoners;
}

function countStones(board: Board, stone: Stone): number {
  return board.intersections.reduce(
    (sum, row) => sum + row.filter((value) => value === stone).length,
    0
  );
}
