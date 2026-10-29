import { lowConfidenceThreshold } from './stones/classify';

export { lowConfidenceThreshold };
export const CONFIDENCE_THRESHOLD_KEY = 'goScoreConfidenceThreshold';

export function readConfidenceThreshold(): number {
  if (typeof window === 'undefined') return lowConfidenceThreshold;
  try {
    const raw = window.localStorage.getItem(CONFIDENCE_THRESHOLD_KEY);
    if (raw === null) return lowConfidenceThreshold;
    const value = Number(raw);
    if (!Number.isFinite(value) || value < 0 || value > 1) return lowConfidenceThreshold;
    return value;
  } catch {
    return lowConfidenceThreshold;
  }
}

export function writeConfidenceThreshold(value: number): void {
  if (typeof window === 'undefined') return;
  if (!Number.isFinite(value) || value < 0 || value > 1) return;
  try {
    window.localStorage.setItem(CONFIDENCE_THRESHOLD_KEY, String(value));
  } catch {
    // localStorage may be unavailable in private modes.
  }
}
