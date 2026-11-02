// @vitest-environment node

import { describe, expect, it } from 'vitest';
import { loadSavedCorners } from './photo-fixtures';
import {
  cornersDownloadName,
  cornersOnImage,
  formatSavedCorners,
  parseSavedCorners
} from './saved-corners';

const quad = [
  { x: 10.004, y: 12.2 },
  { x: 400, y: 11 },
  { x: 398.5, y: 390 },
  { x: 14, y: 388.126 }
] as const;

describe('parseSavedCorners', () => {
  it('reads four points in corner-editor order', () => {
    expect(parseSavedCorners({ corners: quad }).corners).toEqual([
      { x: 10.004, y: 12.2 },
      { x: 400, y: 11 },
      { x: 398.5, y: 390 },
      { x: 14, y: 388.126 }
    ]);
  });

  it('keeps the fitted preview size when the file records it', () => {
    expect(parseSavedCorners({ width: 1600, height: 1200, corners: quad })).toMatchObject({
      width: 1600,
      height: 1200
    });
  });

  it('rejects a file that is not four finite points', () => {
    expect(() => parseSavedCorners({ corners: quad.slice(0, 3) })).toThrow(/four points/);
    expect(() =>
      parseSavedCorners({ corners: [{ x: 1, y: Number.NaN }, ...quad.slice(1)] })
    ).toThrow(/finite/);
    expect(() => parseSavedCorners(null)).toThrow(/corners array/);
  });
});

describe('formatSavedCorners', () => {
  it('writes the file the loader reads back', () => {
    const text = formatSavedCorners([...quad], 1600, 1200);
    expect(parseSavedCorners(JSON.parse(text))).toEqual({
      width: 1600,
      height: 1200,
      corners: [
        { x: 10, y: 12.2 },
        { x: 400, y: 11 },
        { x: 398.5, y: 390 },
        { x: 14, y: 388.13 }
      ]
    });
    expect(text.endsWith('\n')).toBe(true);
  });
});

describe('cornersOnImage', () => {
  it('scales fitted preview corners onto the full fixture photo', () => {
    const saved = parseSavedCorners({
      width: 1600,
      height: 1200,
      corners: [
        { x: 160, y: 120 },
        { x: 1440, y: 120 },
        { x: 1440, y: 1080 },
        { x: 160, y: 1080 }
      ]
    });
    expect(cornersOnImage(saved, 3200, 2400)).toEqual([
      { x: 320, y: 240 },
      { x: 2880, y: 240 },
      { x: 2880, y: 2160 },
      { x: 320, y: 2160 }
    ]);
  });

  it('assumes the app fitted size when the file has no width', () => {
    const saved = parseSavedCorners({
      corners: [
        { x: 160, y: 120 },
        { x: 1440, y: 120 },
        { x: 1440, y: 1080 },
        { x: 160, y: 1080 }
      ]
    });
    // 5712×4284 fits to 1600×1200
    expect(cornersOnImage(saved, 5712, 4284)[0]).toEqual({
      x: 160 * (5712 / 1600),
      y: 120 * (4284 / 1200)
    });
  });
});

describe('loadSavedCorners', () => {
  it('returns null until a fixture has a corners file', () => {
    expect(loadSavedCorners('card-9x9-complete-a', 100, 100)).toBeNull();
  });

  it('scales a large-photo export onto the full fixture image', () => {
    const corners = loadSavedCorners('wood-19x19-lategame-uclib-dave', 5712, 4284);
    expect(corners?.[1].x).toBeGreaterThan(4000);
  });
});

describe('cornersDownloadName', () => {
  it('uses the photo stem so the file can sit beside the fixture', () => {
    expect(cornersDownloadName('card-19x19-lategame.jpg')).toBe('card-19x19-lategame.corners.json');
    expect(cornersDownloadName('from-internet/wood-9x9-complete.png')).toBe(
      'wood-9x9-complete.corners.json'
    );
  });
});
