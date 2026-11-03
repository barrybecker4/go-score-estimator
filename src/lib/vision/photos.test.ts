// @vitest-environment node

import { createRequire } from 'node:module';
import type { CV } from '@techstark/opencv-js';
import { beforeAll, describe, expect, it } from 'vitest';
import { alignPhoto } from './board/align';
import { detectBoardCorners } from './board/detect';
import { straightenedSide } from './geometry/quad';
import {
  collectPhotoFixtures,
  diffStones,
  imperfectPhotoFixtures,
  loadExpectedBoard,
  loadPhotoFixture,
  loadSavedCorners,
  photoFixturesDir
} from './photo-fixtures';
import { readBoard } from './stones/classify';
import { warpBoard } from './warp';

const require = createRequire(import.meta.url);
const imperfect = new Set<string>(imperfectPhotoFixtures);
const fixtures = collectPhotoFixtures(photoFixturesDir).filter((name) => !imperfect.has(name));

let cv: CV;

beforeAll(async () => {
  cv = await require('@techstark/opencv-js');
}, 30000);

describe('real board photo fixtures', () => {
  it.each(fixtures)(
    'reads %s',
    (name) => {
      const expected = loadExpectedBoard(name);
      const image = loadPhotoFixture(name);

      expect(image.width).toBe(expected.width);
      expect(image.height).toBe(expected.height);
      expect(image.data.some((value, index) => index % 4 !== 3 && value !== 0)).toBe(true);

      const saved = loadSavedCorners(name, image.width, image.height);
      const aligned = saved
        ? { corners: saved, found: true as const }
        : alignPhoto(image, detectBoardCorners(cv, image));
      expect(aligned.found).toBe(true);

      const warped = warpBoard(cv, image, aligned.corners, straightenedSide);
      const read = readBoard(warped, expected.size);

      expect(read.size).toBe(expected.size);
      const actual = read.samples.map((row) => row.map((sample) => sample.stone));
      expect(diffStones(actual, expected.stones)).toEqual([]);
    },
    60000
  );
});
