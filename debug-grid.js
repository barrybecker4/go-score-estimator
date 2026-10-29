import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { decode } from 'jpeg-js';

const require = createRequire(import.meta.url);
const cv = await require('@techstark/opencv-js');

// Load modules
const { detectBoardCorners } = await import('./src/lib/vision/board/detect.js');
const { alignPhoto } = await import('./src/lib/vision/board/align.js');
const { straightenedSide } = await import('./src/lib/vision/geometry/quad.js');
const { warpBoard } = await import('./src/lib/vision/warp.js');
const { readBoard } = await import('./src/lib/vision/stones/classify.js');

const fixturesDir = fileURLToPath(new URL('./tests/fixtures/photos', import.meta.url));
const name = 'card-9x9-partial-diagonal';

// Load image
const raw = decode(readFileSync(join(fixturesDir, `${name}.jpg`)), { formatAsRGBA: true });
const image = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);

console.log('Image dimensions:', image.width, 'x', image.height);

// Load expected
const lines = readFileSync(join(fixturesDir, `${name}.board.txt`), 'utf8').trim().split(/\r?\n/);
const [sizeText, widthText, heightText] = lines[0].split(/\s+/);
const size = Number(sizeText);
console.log('Expected size:', size);

// Detect board
const detected = detectBoardCorners(cv, image);
console.log('Detected corners:', detected);

const aligned = alignPhoto(image, detected);
console.log('Aligned found:', aligned.found);
console.log('Aligned corners:', aligned.corners);

const warped = warpBoard(cv, image, aligned.corners, straightenedSide);
console.log('Warped dimensions:', warped.width, 'x', warped.height);

const read = readBoard(warped, size);
console.log('Read size:', read.size);
console.log('Read samples grid:', read.samples.length, 'x', read.samples[0].length);

// Show first few rows
console.log('\nFirst 3 rows of detected stones:');
for (let y = 0; y < 3; y++) {
  const row = read.samples[y].map(s => s.stone === 'black' ? 'B' : s.stone === 'white' ? 'W' : '.').join('');
  console.log(`Row ${y}: ${row}`);
}

console.log('\nExpected first 3 rows:');
for (let y = 0; y < 3; y++) {
  console.log(`Row ${y}: ${lines[y + 1]}`);
}

console.log('\nLast 3 rows of detected stones:');
for (let y = 6; y < 9; y++) {
  const row = read.samples[y].map(s => s.stone === 'black' ? 'B' : s.stone === 'white' ? 'W' : '.').join('');
  console.log(`Row ${y}: ${row}`);
}

console.log('\nExpected last 3 rows:');
for (let y = 6; y < 9; y++) {
  console.log(`Row ${y}: ${lines[y + 1]}`);
}
