import { describe, expect, it } from 'vitest';
import { judge, rgbLightness } from './lightness';

describe('rgbLightness', () => {
  it('maps black and white to Lab L extremes', () => {
    expect(rgbLightness(0, 0, 0)).toBe(0);
    expect(rgbLightness(255, 255, 255)).toBe(100);
  });
});

describe('judge', () => {
  it('treats absolute contrast below 10 as empty', () => {
    expect(judge({ lightness: 50, contrast: 9, coolness: 0 }).stone).toBeNull();
    expect(judge({ lightness: 50, contrast: 9, coolness: 0 }).confidence).toBe(0.92);
    expect(judge({ lightness: 50, contrast: -9, coolness: 0 }).stone).toBeNull();
  });

  it('marks black at the contrast boundaries', () => {
    expect(judge({ lightness: 40, contrast: -10, coolness: 0 })).toEqual({
      stone: 'black',
      confidence: 0,
      features: { lightness: 40, contrast: -10, coolness: 0 }
    });
    expect(judge({ lightness: 30, contrast: -20, coolness: 0 }).confidence).toBe(1);
    expect(judge({ lightness: 20, contrast: -30, coolness: 0 }).stone).toBe('black');
    expect(judge({ lightness: 20, contrast: -30, coolness: 0 }).confidence).toBe(1);
  });

  it('marks white for positive contrast', () => {
    expect(judge({ lightness: 70, contrast: 20, coolness: 0 }).stone).toBe('white');
    expect(judge({ lightness: 70, contrast: 20, coolness: 0 }).confidence).toBe(1);
  });
});
