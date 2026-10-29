// @vitest-environment node

import { createRequire } from 'node:module';
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CV } from '@techstark/opencv-js';
import { decode, encode } from 'jpeg-js';
import { beforeAll, it } from 'vitest';
import { alignPhoto } from './board/align';
import { detectBoardCorners } from './board/detect';
import { straightenedSide } from './geometry/quad';
import { locateGrid } from './grid/locate';
import { classifyBoard } from './stones/classify';
import { warpBoard } from './warp';

const require = createRequire(import.meta.url);
const fixtures = fileURLToPath(new URL('../../../tests/fixtures/photos', import.meta.url));
const out = '/tmp/go-9x9-warped';
let cv: CV;

beforeAll(async () => {
  if (typeof globalThis.ImageData === 'undefined') {
    globalThis.ImageData = class ImageData {
      data: Uint8ClampedArray;
      width: number;
      height: number;
      constructor(data: Uint8ClampedArray, width: number, height: number) {
        this.data = data;
        this.width = width;
        this.height = height;
      }
    } as unknown as typeof globalThis.ImageData;
  }
  mkdirSync(out, { recursive: true });
  cv = await require('@techstark/opencv-js');
}, 30000);

it(
  'dumps 9x9 warped fixtures',
  () => {
    for (const name of [
      'wood-9x9-partial-columns',
      'wood-9x9-partial-rows',
      'wood-9x9-partial-diagonal',
      'wood-9x9-partial-corners',
      'wood-9x9-complete-a',
      'wood-9x9-complete-b'
    ]) {
      const raw = decode(readFileSync(join(fixtures, `${name}.jpg`)), { formatAsRGBA: true });
      const image = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
      const detected = detectBoardCorners(cv, image);
      const aligned = alignPhoto(image, detected);
      const warped = warpBoard(cv, image, aligned.corners, straightenedSide);
      const jpg = encode({ data: warped.data, width: warped.width, height: warped.height }, 90);
      writeFileSync(join(out, `${name}-warped.jpg`), jpg.data);
      const grid = locateGrid(warped);
      const draft =
        grid == null
          ? 'NO_GRID'
          : classifyBoard(warped, grid.size as 9 | 13 | 19, grid)
              .map((row) =>
                row.map((s) => (s.stone === 'black' ? 'B' : s.stone === 'white' ? 'W' : '.')).join('')
              )
              .join('\n');
      writeFileSync(join(out, `${name}-draft.txt`), `${grid?.size ?? 'none'}\n${draft}\n`);
      console.log(name, { confident: detected.confident, found: aligned.found, grid: grid?.size ?? null });
    }
  },
  120000
);
