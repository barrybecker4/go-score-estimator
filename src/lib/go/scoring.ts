import { getEmptyRegions, neighbors, updateStone } from './board';
import type { Board, CapturedStones, Point, ScoreOptions, ScoreResult, Stone } from './types';

export function removeDeadStones(
  board: Board,
  deadPoints: Point[]
): { board: Board; removed: CapturedStones } {
  const removed: CapturedStones = { black: 0, white: 0 };
  const seen = new Set<string>();
  let next = board;

  for (const point of deadPoints) {
    const key = `${point.x},${point.y}`;
    if (seen.has(key)) continue;
    seen.add(key);

    neighbors(next, point);
    const stone = next.intersections[point.y][point.x];
    if (stone === null) continue;

    removed[stone] += 1;
    next = updateStone(next, point, null);
  }

  return { board: next, removed };
}

export function scorePosition(board: Board, options: ScoreOptions): ScoreResult {
  const captured = options.captured ?? { black: 0, white: 0 };
  const { board: liveBoard, removed } = removeDeadStones(board, options.deadPoints ?? []);
  let blackTerritory = 0;
  let whiteTerritory = 0;
  const neutral: Point[] = [];

  for (const region of getEmptyRegions(liveBoard)) {
    if (region.adjacentBlack && !region.adjacentWhite) blackTerritory += region.points.length;
    else if (region.adjacentWhite && !region.adjacentBlack) whiteTerritory += region.points.length;
    else neutral.push(...region.points);
  }
  neutral.sort((a, b) => a.y - b.y || a.x - b.x);

  const blackStones = countStones(liveBoard, 'black');
  const whiteStones = countStones(liveBoard, 'white');
  const blackPrisoners = options.ruleset === 'japanese' ? captured.white + removed.white : 0;
  const whitePrisoners = options.ruleset === 'japanese' ? captured.black + removed.black : 0;
  const blackTotal =
    options.ruleset === 'chinese'
      ? blackStones + blackTerritory + blackPrisoners
      : blackTerritory + blackPrisoners;
  const whiteTotal =
    options.ruleset === 'chinese'
      ? whiteStones + whiteTerritory + whitePrisoners + options.komi
      : whiteTerritory + whitePrisoners + options.komi;
  const margin = Math.abs(blackTotal - whiteTotal);

  return {
    black: {
      stones: blackStones,
      territory: blackTerritory,
      prisoners: blackPrisoners,
      total: blackTotal
    },
    white: {
      stones: whiteStones,
      territory: whiteTerritory,
      prisoners: whitePrisoners,
      komi: options.komi,
      total: whiteTotal
    },
    neutral,
    winner: blackTotal === whiteTotal ? 'tie' : blackTotal > whiteTotal ? 'black' : 'white',
    margin
  };
}

function countStones(board: Board, stone: Stone): number {
  return board.intersections.reduce(
    (sum, row) => sum + row.filter((value) => value === stone).length,
    0
  );
}
