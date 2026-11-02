// @vitest-environment node

import { writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import type { CV } from '@techstark/opencv-js';
import { beforeAll, expect, it } from 'vitest';
import { alignPhoto } from './board/align';
import { detectBoardCorners } from './board/detect';
import { diagnoseReading, formatDiagnosis, type FixtureDiagnosis } from './diagnose';
import { straightenedSide } from './geometry/quad';
import { locateGrid } from './grid/locate';
import { collectPhotoFixtures, loadExpectedBoard, loadPhotoFixture } from './photo-fixtures';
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
// tests/vision-diagnosis.txt so the diff can be committed. Board size comes
// from the fixture label, matching the UI path that requires choosing size.
it('reports board, grid, and stone stages for every photo fixture', async () => {
  const rows: FixtureDiagnosis[] = [];
  for (const name of collectPhotoFixtures()) {
    const expected = loadExpectedBoard(name);
    const image = loadPhotoFixture(name);
    const detected = detectBoardCorners(cv, image);
    const aligned = alignPhoto(image, detected);
    const warped = warpBoard(cv, image, aligned.corners, straightenedSide);
    const grid = locateGrid(warped, undefined, { size: expected.size });
    const sizeMatched = aligned.found && grid?.size === expected.size;
    const actual = sizeMatched
      ? classifyBoard(warped, expected.size, grid).map((row) => row.map((sample) => sample.stone))
      : null;
    const cnnActual = sizeMatched
      ? (await classifyBoardWithModel(warped, expected.size, model, grid)).map((row) =>
          row.map((sample) => sample.stone)
        )
      : null;
    rows.push(
      diagnoseReading({
        name,
        found: aligned.found,
        detectedSize: grid?.size ?? null,
        expectedSize: expected.size,
        actual,
        expected: expected.stones,
        cnnActual
      })
    );
  }

  const report = formatDiagnosis(rows);
  console.log(`\n${report}\n`);
  writeFileSync(diagnosisReportPath, `${report}\n`);
  expect(rows.length).toBeGreaterThan(0);
  expect(rows.every((row) => row.grid.length > 0)).toBe(true);
}, 600000);
