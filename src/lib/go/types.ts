export type Stone = 'black' | 'white' | null;
export type BoardSize = 9 | 13 | 19;
export type Point = { x: number; y: number };
export type Board = { size: BoardSize; intersections: Stone[][] };
export type GroupStatus = 'alive' | 'dead' | 'ambiguous';
export type Ruleset = 'chinese' | 'japanese';
