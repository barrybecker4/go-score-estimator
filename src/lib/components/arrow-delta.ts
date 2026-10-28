export type Delta = { x: number; y: number };

export function arrowDelta(key: string): Delta | null {
  const movement: Record<string, Delta> = {
    ArrowLeft: { x: -1, y: 0 },
    ArrowRight: { x: 1, y: 0 },
    ArrowUp: { x: 0, y: -1 },
    ArrowDown: { x: 0, y: 1 }
  };
  return movement[key] ?? null;
}
