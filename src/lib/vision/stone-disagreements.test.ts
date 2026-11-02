// @vitest-environment node

import { mkdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CV } from '@techstark/opencv-js';
import { beforeAll, expect, it } from 'vitest';
import { alignPhoto } from './board/align';
import { detectBoardCorners } from './board/detect';
import { straightenedSide } from './geometry/quad';
import { locateGrid } from './grid/locate';
import { collectPhotoFixtures, loadExpectedBoard, loadPhotoFixture } from './photo-fixtures';
import { boardLayout } from './stones/classify';
import {
  classifyBoardWithModel,
  cropIntersectionRgb,
  loadStoneModel,
  type LoadedStoneModel
} from './stones/model';
import { warpBoard } from './warp';

const require = createRequire(import.meta.url);
const outRoot = fileURLToPath(new URL('../../../tests/stone-disagreements', import.meta.url));

let cv: CV;
let model: LoadedStoneModel;

beforeAll(async () => {
  cv = await require('@techstark/opencv-js');
  model = await loadStoneModel();
}, 60000);

// Opt-in review queue. `npm run vision:disagreements` writes crops where the
// CNN and board.txt disagree so a person can fix labels. Not training data yet.
it('writes CNN vs board.txt disagreement crops', async () => {
  mkdirSync(outRoot, { recursive: true });
  const index: {
    fixture: string;
    x: number;
    y: number;
    expected: string;
    predicted: string;
    confidence: number;
    crop: string;
  }[] = [];

  for (const name of collectPhotoFixtures()) {
    const expected = loadExpectedBoard(name);
    const image = loadPhotoFixture(name);
    const detected = detectBoardCorners(cv, image);
    const aligned = alignPhoto(image, detected);
    if (!aligned.found) continue;
    const warped = warpBoard(cv, image, aligned.corners, straightenedSide);
    const grid = locateGrid(warped, undefined, { size: expected.size });
    if (!grid) continue;

    const samples = await classifyBoardWithModel(warped, expected.size, model, grid);
    const layout = boardLayout(warped, expected.size, grid);
    const fixtureDir = join(outRoot, name.replaceAll('/', '__'));
    mkdirSync(fixtureDir, { recursive: true });

    for (let y = 0; y < expected.size; y += 1) {
      for (let x = 0; x < expected.size; x += 1) {
        const wanted = expected.stones[y][x];
        const sample = samples[y][x];
        if (sample.stone === wanted) continue;
        const cropName = `${x}-${y}.ppm`;
        const pixels = cropIntersectionRgb(
          warped,
          layout.centers[y][x],
          layout.spacing,
          model.meta.inputSize,
          model.meta.cropScale
        );
        writeFileSync(join(fixtureDir, cropName), encodePpm(pixels, model.meta.inputSize));
        index.push({
          fixture: name,
          x,
          y,
          expected: label(wanted),
          predicted: label(sample.stone),
          confidence: sample.confidence,
          crop: join(name.replaceAll('/', '__'), cropName)
        });
      }
    }
  }

  writeFileSync(join(outRoot, 'index.json'), `${JSON.stringify(index, null, 2)}\n`);
  console.log(`\nWrote ${index.length} disagreements under ${outRoot}\n`);
  expect(index.length).toBeGreaterThanOrEqual(0);
}, 600000);

function label(stone: 'black' | 'white' | null): string {
  if (stone === 'black') return 'B';
  if (stone === 'white') return 'W';
  return '.';
}

function encodePpm(rgba: Uint8ClampedArray, size: number): Buffer {
  const header = Buffer.from(`P6\n${size} ${size}\n255\n`, 'ascii');
  const rgb = Buffer.alloc(size * size * 3);
  for (let index = 0; index < size * size; index += 1) {
    rgb[index * 3] = rgba[index * 4];
    rgb[index * 3 + 1] = rgba[index * 4 + 1];
    rgb[index * 3 + 2] = rgba[index * 4 + 2];
  }
  return Buffer.concat([header, rgb]);
}
