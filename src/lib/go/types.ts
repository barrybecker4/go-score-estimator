export type Stone = 'black' | 'white' | null;
export type BoardSize = 9 | 13 | 19;
export type Point = { x: number; y: number };
export type Board = { size: BoardSize; intersections: Stone[][] };
export type GroupStatus = 'alive' | 'dead' | 'ambiguous';
export type GroupMark = GroupStatus | 'unsure-alive' | 'unsure-dead';
export type Ruleset = 'chinese' | 'japanese';
export type GamePhase = 'early' | 'middle' | 'late';
export type CapturedStones = { black: number; white: number };
export type PlayerScore = {
  stones: number;
  territory: number;
  prisoners: number;
  total: number;
};
export type ScoreResult = {
  black: PlayerScore;
  white: PlayerScore & { komi: number };
  blackTerritory: Point[];
  whiteTerritory: Point[];
  neutral: Point[];
  winner: 'black' | 'white' | 'tie';
  margin: number;
  phase: GamePhase;
  estimated: boolean;
};
export type ScoreOptions = {
  ruleset: Ruleset;
  komi: number;
  deadPoints?: Point[];
  captured?: CapturedStones;
  ownership?: number[][] | null;
};
