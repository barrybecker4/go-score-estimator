import { describe, expect, it } from 'vitest';
import { NEUTRAL_ATTENTION_THRESHOLD, shouldShowNeutralAttention } from './neutral-attention';

describe('shouldShowNeutralAttention', () => {
  it('uses a threshold of 20 exclusive', () => {
    expect(NEUTRAL_ATTENTION_THRESHOLD).toBe(20);
    expect(shouldShowNeutralAttention(20)).toBe(false);
    expect(shouldShowNeutralAttention(21)).toBe(true);
    expect(shouldShowNeutralAttention(0)).toBe(false);
    expect(shouldShowNeutralAttention(153)).toBe(true);
  });
});
