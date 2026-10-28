import { comparePoints } from './board';
import type { Board, CapturedStones, Point, Ruleset } from './types';

export type SgfPosition = {
  board: Board;
  ruleset: Ruleset;
  komi: number;
  deadPoints?: readonly Point[];
  captured?: CapturedStones;
};

export function escapeSgf(value: string): string {
  return value.replaceAll('\\', '\\\\').replaceAll(']', '\\]');
}

export function toSgf(position: SgfPosition): string {
  const captured = position.captured ?? { black: 0, white: 0 };
  const black: string[] = [];
  const white: string[] = [];

  for (let y = 0; y < position.board.size; y += 1) {
    for (let x = 0; x < position.board.size; x += 1) {
      const stone = position.board.intersections[y][x];
      const coordinate = sgfPoint(x, y);
      if (stone === 'black') black.push(coordinate);
      if (stone === 'white') white.push(coordinate);
    }
  }

  const dead = (position.deadPoints ?? [])
    .filter((point) => position.board.intersections[point.y]?.[point.x])
    .sort(comparePoints)
    .map((point) => sgfPoint(point.x, point.y));
  const comment = escapeSgf(
    `MA marks dead stones. Captured black stones: ${captured.black}. Captured white stones: ${captured.white}.`
  );
  const properties = [
    'GM[1]',
    'FF[4]',
    `SZ[${position.board.size}]`,
    `KM[${position.komi}]`,
    `RU[${position.ruleset === 'japanese' ? 'Japanese' : 'Chinese'}]`,
    pointList('AB', black),
    pointList('AW', white),
    pointList('MA', dead),
    `C[${comment}]`
  ].filter((property) => property.length > 0);

  return `(;${properties.join('')})`;
}

function sgfPoint(x: number, y: number): string {
  return String.fromCharCode(97 + x) + String.fromCharCode(97 + y);
}

function pointList(property: string, points: string[]): string {
  if (points.length === 0) return '';
  return `${property}${points.map((point) => `[${point}]`).join('')}`;
}
