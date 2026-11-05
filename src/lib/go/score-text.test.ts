import { describe, expect, it } from 'vitest';
import { formatPoints, outcomeText, parseDecimal, parseNonNegativeInt } from './score-text';

describe('score text', () => {
  it('formats integers without a decimal', () => {
    expect(formatPoints(6)).toBe('6');
    expect(formatPoints(6.5)).toBe('6.5');
  });

  it('names the winner or Jigo for a tie', () => {
    expect(outcomeText('tie', 0)).toBe('Jigo');
    expect(outcomeText('black', 6.5)).toBe('Black wins by 6.5');
    expect(outcomeText('white', 22.5)).toBe('White wins by 22.5');
  });

  it('rejects blank and non-numeric input', () => {
    expect(parseDecimal('')).toBeNull();
    expect(parseDecimal('nope')).toBeNull();
    expect(parseDecimal('6.5')).toBe(6.5);
  });

  it('parses non-negative integers and rejects other text', () => {
    expect(parseNonNegativeInt('0')).toBe(0);
    expect(parseNonNegativeInt('50')).toBe(50);
    expect(parseNonNegativeInt('')).toBeNull();
    expect(parseNonNegativeInt(' 3 ')).toBeNull();
    expect(parseNonNegativeInt('6.5')).toBeNull();
    expect(parseNonNegativeInt('-1')).toBeNull();
    expect(parseNonNegativeInt('+2')).toBeNull();
    expect(parseNonNegativeInt('nope')).toBeNull();
  });
});
