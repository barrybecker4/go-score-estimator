import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  AMBIGUITY_THRESHOLD_KEY,
  defaultAmbiguityStrictness,
  readAmbiguityStrictness,
  writeAmbiguityStrictness
} from './ambiguity-threshold';

afterEach(() => {
  window.localStorage.removeItem(AMBIGUITY_THRESHOLD_KEY);
});

describe('ambiguity strictness persistence', () => {
  it('defaults to a milder setting than today’s cutoffs', () => {
    expect(defaultAmbiguityStrictness).toBe(0.55);
    expect(readAmbiguityStrictness()).toBe(0.55);
  });

  it('reads and writes a stored value', () => {
    writeAmbiguityStrictness(0.2);
    expect(readAmbiguityStrictness()).toBe(0.2);
  });

  it('ignores out-of-range stored values', () => {
    window.localStorage.setItem(AMBIGUITY_THRESHOLD_KEY, '2');
    expect(readAmbiguityStrictness()).toBe(defaultAmbiguityStrictness);
  });

  it('swallows localStorage write failures', () => {
    const setItem = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('quota');
    });
    expect(() => writeAmbiguityStrictness(0.1)).not.toThrow();
    setItem.mockRestore();
  });
});
