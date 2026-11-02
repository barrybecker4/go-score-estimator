// @vitest-environment node

import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { BoardSize, Stone } from '#lib/go/types';
import type { CV } from '@techstark/opencv-js';
import { beforeAll, expect, it } from 'vitest';
import { alignPhoto } from './board/align';
import { detectBoardCorners } from './board/detect';
import { diagnoseReading, formatDiagnosis, type FixtureDiagnosis } from './diagnose';
import { straightenedSide, type Quadrilateral } from './geometry/quad';
import { locateGrid } from './grid/locate';
import {
  collectPhotoFixtures,
  loadExpectedBoard,
  loadPhotoFixture,
  loadSavedCorners
} from './photo-fixtures';
import { classifyBoard } from './stones/classify';
import { classifyBoardWithModel, loadStoneModel, type LoadedStoneModel } from './stones/model';
import { warpBoard } from './warp';

const require = createRequire(import.meta.url);
const diagnosisReportPath = fileURLToPath(
  new URL('../../../tests/vision-diagnosis.txt', import.meta.url)
);
let cv: CV;
let model: LoadedStoneModel;

beforeAll(async () => {
  cv = await require('@techstark/opencv-js');
  model = await loadStoneModel();
}, 60000);

// Opt-in benchmark. `npm run vision:diagnose` prints grid shift and residual
// stone errors for every fixture without failing on accuracy, and rewrites
// tests/vision-diagnosis.txt so the diff can be committed. The auto section
// uses detect + align. The corners section warps a checked quadrilateral when
// the fixture has one, matching Read stones after the corners are placed.
it('reports board, grid, and stone stages for every photo fixture', async () => {
  const autoRows: FixtureDiagnosis[] = [];
  const cornerRows: FixtureDiagnosis[] = [];
  for (const name of collectPhotoFixtures()) {
    const expected = loadExpectedBoard(name);
    const image = loadPhotoFixture(name);
    const detected = detectBoardCorners(cv, image);
    const aligned = alignPhoto(image, detected);
    autoRows.push(
      await readFixture(cv, model, name, image, aligned.corners, aligned.found, expected)
    );
    const saved = loadSavedCorners(name, image.width, image.height);
    if (saved) {
      cornerRows.push(await readFixture(cv, model, name, image, saved, true, expected));
    }
  }

  const report = `${formatDiagnosis(autoRows, 'auto')}\n\n${formatDiagnosis(cornerRows, 'corners')}`;
  console.log(`\n${report}\n`);
  writeFileSync(diagnosisReportPath, `${report}\n`);
  expect(autoRows.length).toBeGreaterThan(0);
  expect(autoRows.every((row) => row.grid.length > 0)).toBe(true);
}, 600000);

async function readFixture(
  cv: CV,
  model: LoadedStoneModel,
  name: string,
  image: ImageData,
  corners: Quadrilateral,
  found: boolean,
  expected: { size: BoardSize; stones: Stone[][] }
): Promise<FixtureDiagnosis> {
  const warped = warpBoard(cv, image, corners, straightenedSide);
  const grid = locateGrid(warped, undefined, { size: expected.size });
  const sizeMatched = found && grid?.size === expected.size;
  const actual = sizeMatched
    ? classifyBoard(warped, expected.size, grid).map((row) => row.map((sample) => sample.stone))
    : null;
  const cnnActual = sizeMatched
    ? (await classifyBoardWithModel(warped, expected.size, model, grid)).map((row) =>
        row.map((sample) => sample.stone)
      )
    : null;
  return diagnoseReading({
    name,
    found,
    detectedSize: grid?.size ?? null,
    expectedSize: expected.size,
    actual,
    expected: expected.stones,
    cnnActual
  });
}
