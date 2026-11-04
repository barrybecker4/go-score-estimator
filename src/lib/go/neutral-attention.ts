export const NEUTRAL_ATTENTION_THRESHOLD = 20;

export function shouldShowNeutralAttention(neutralCount: number): boolean {
  return neutralCount > NEUTRAL_ATTENTION_THRESHOLD;
}
