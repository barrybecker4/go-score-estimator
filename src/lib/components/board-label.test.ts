import { describe, expect, it } from 'vitest';
import { intersectionLabel } from './board-label';

describe('intersectionLabel', () => {
  it('describes empty, review, and group marks', () => {
    expect(intersectionLabel(0, 0, null, {})).toBe('Row 1, column 1: empty');
    expect(intersectionLabel(1, 2, 'black', { review: true })).toBe(
      'Row 3, column 2: black, needs review'
    );
    expect(intersectionLabel(0, 0, 'white', { status: 'alive' })).toBe(
      'Row 1, column 1: white, alive'
    );
    expect(intersectionLabel(0, 0, 'black', { status: 'dead' })).toBe(
      'Row 1, column 1: black, dead'
    );
    expect(intersectionLabel(0, 0, 'black', { status: 'unsure-alive' })).toBe(
      'Row 1, column 1: black, unsure, counted as alive'
    );
    expect(intersectionLabel(0, 0, 'white', { status: 'unsure-dead' })).toBe(
      'Row 1, column 1: white, unsure, counted as dead'
    );
    expect(intersectionLabel(0, 0, 'black', { status: 'ambiguous' })).toBe(
      'Row 1, column 1: black, unsure'
    );
  });

  it('includes recognition confidence and review wording', () => {
    expect(intersectionLabel(0, 0, 'white', { confidence: 0.95 })).toBe(
      'Row 1, column 1: white, 95% confident'
    );
    expect(intersectionLabel(0, 0, 'white', { confidence: 0.612, review: true })).toBe(
      'Row 1, column 1: white, 61% confident, needs review'
    );
  });

  it('includes inferred territory ownership', () => {
    expect(intersectionLabel(0, 0, null, { territory: 'black' })).toBe(
      'Row 1, column 1: empty, black territory'
    );
    expect(intersectionLabel(1, 1, 'white', { territory: 'black', status: 'dead' })).toBe(
      'Row 2, column 2: white, dead, black territory'
    );
  });
});
