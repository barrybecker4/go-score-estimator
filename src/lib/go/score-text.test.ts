import { describe, expect, it } from 'vitest';
import { formatPoints, outcomeText, parseDecimal } from './score-text';

describe('score text', () => {
  it('formats integers without a decimal', () => {
    expect(formatPoints(6)).toBe('6');
    expect(formatPoints(6.5)).toBe('6.5');
  });

  it('names the winner or a tie', () => {
    expect(outcomeText('tie', 0)).toBe('The game is a tie');
    expect(outcomeText('black', 6.5)).toBe('Black wins by 6.5');
  });

  it('rejects blank and non-numeric input', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('nope')).toBeNull();
    expect(parseDecimal('6.5')).toBe(6.5);
  });
});
