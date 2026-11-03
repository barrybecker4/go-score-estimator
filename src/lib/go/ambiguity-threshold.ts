export const defaultAmbiguityStrictness = 0.55;
export const AMBIGUITY_THRESHOLD_KEY = 'goScoreAmbiguityStrictness';

export function readAmbiguityStrictness(): number {
  if (typeof window === 'undefined') return defaultAmbiguityStrictness;
  try {
    const raw = window.localStorage.getItem(AMBIGUITY_THRESHOLD_KEY);
    if (raw === null) return defaultAmbiguityStrictness;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) return defaultAmbiguityStrictness;
    return value;
  } catch {
    return defaultAmbiguityStrictness;
  }
}

export function writeAmbiguityStrictness(value: number): void {
  if (typeof window === 'undefined') return;
  if (!Number.isFinite(value) || value < 0 || value > 1) return;
  try {
    window.localStorage.setItem(AMBIGUITY_THRESHOLD_KEY, String(value));
  } catch {
    // localStorage may be unavailable in private modes.
  }
}
