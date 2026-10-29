import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  CONFIDENCE_THRESHOLD_KEY,
  lowConfidenceThreshold,
  readConfidenceThreshold,
  writeConfidenceThreshold
} from './confidence-threshold';

describe('confidence threshold storage', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('falls back to the built-in default when nothing is saved', () => {
    expect(readConfidenceThreshold()).toBe(lowConfidenceThreshold);
  });

  it('reads a saved cutoff between 0 and 1', () => {
    localStorage.setItem(CONFIDENCE_THRESHOLD_KEY, '0.4');
    expect(readConfidenceThreshold()).toBe(0.4);
  });

  it('ignores unreadable or out-of-range values', () => {
    localStorage.setItem(CONFIDENCE_THRESHOLD_KEY, 'nope');
    expect(readConfidenceThreshold()).toBe(lowConfidenceThreshold);
    localStorage.setItem(CONFIDENCE_THRESHOLD_KEY, '1.5');
    expect(readConfidenceThreshold()).toBe(lowConfidenceThreshold);
  });

  it('writes the cutoff for the next photo', () => {
    writeConfidenceThreshold(0.55);
    expect(localStorage.getItem(CONFIDENCE_THRESHOLD_KEY)).toBe('0.55');
    expect(readConfidenceThreshold()).toBe(0.55);
  });
});
