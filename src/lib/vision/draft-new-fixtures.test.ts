// @vitest-environment node

import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import type { CV } from '@techstark/opencv-js';
import { encode } from 'jpeg-js';
import { beforeAll, it } from 'vitest';
import { alignPhoto } from './board/align';
import { detectBoardCorners } from './board/detect';
import { straightenedSide } from './geometry/quad';
import {
  loadPhotoFixture,
  loadSavedCorners,
  photoFixturesDir
} from './photo-fixtures';
import { readBoard } from './stones/classify';
import { warpBoard } from './warp';

const require = createRequire(import.meta.url);
const stems = [
  'wood-19x19-earlygame-jaiying',
  'wood-19x19-earlygame-oldboard',
  'wood-19x19-earlygame-sherwood',
  'wood-19x19-midgame-sherwood'
] as const;
const out = '/tmp/go-new-fixtures';

let cv: CV;

beforeAll(async () => {
  mkdirSync(out, { recursive: true });
  cv = await require('@techstark/opencv-js');
}, 30000);

it('drafts board.txt and warped dumps for new fixtures', () => {
  for (const name of stems) {
    const image = loadPhotoFixture(name);
    const saved = loadSavedCorners(name, image.width, image.height);
    const aligned = saved
      ? { corners: saved, found: true as const }
      : alignPhoto(image, detectBoardCorners(cv, image));
    const warped = warpBoard(cv, image, aligned.corners, straightenedSide);
    writeFileSync(
      join(out, `${name.replaceAll('/', '__')}-warped.jpg`),
      encode({ data: warped.data, width: warped.width, height: warped.height }, 85).data
    );
    const read = readBoard(warped, 19);
    const rows = read.samples.map((row) =>
      row.map((s) => (s.stone === 'black' ? 'B' : s.stone === 'white' ? 'W' : '.')).join('')
    );
    const text = `19 ${image.width} ${image.height}\n${rows.join('\n')}\n`;
    writeFileSync(join(photoFixturesDir, `${name}.board.txt`), text);
    console.log(name, 'found', aligned.found, 'stones', countStones(rows));
  }
}, 600000);

function countStones(rows: string[]): { B: number; W: number } {
  const joined = rows.join('');
  return { B: [...joined].filter((c) => c === 'B').length, W: [...joined].filter((c) => c === 'W').length };
}
