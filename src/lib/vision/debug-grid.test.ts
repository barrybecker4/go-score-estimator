import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { CV } from '@techstark/opencv-js';
import { decode } from 'jpeg-js';
import { describe, beforeAll, it } from 'vitest';
import { detectBoardCorners } from './board/detect';
import { alignPhoto } from './board/align';
import { straightenedSide } from './geometry/quad';
import { warpBoard } from './warp';
import { readBoard, classifyBoard } from './stones/classify';
import { locateGrid } from './grid/locate';

const require = createRequire(import.meta.url);
const fixturesDir = fileURLToPath(new URL('../../../tests/fixtures/photos', import.meta.url));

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
  cv = await require('@techstark/opencv-js');
}, 30000);

describe('debug grid alignment', () => {
  it('debugs card-9x9-partial-diagonal', () => {
    const name = 'card-9x9-partial-diagonal';
    
    // Load image
    const raw = decode(readFileSync(join(fixturesDir, `${name}.jpg`)), { formatAsRGBA: true });
    const image = new ImageData(new Uint8ClampedArray(raw.data), raw.width, raw.height);
    
    console.log('Image dimensions:', image.width, 'x', image.height);
    
    // Load expected
    const lines = readFileSync(join(fixturesDir, `${name}.board.txt`), 'utf8').trim().split(/\r?\n/);
    const [sizeText] = lines[0].split(/\s+/);
    const size = Number(sizeText);
    console.log('Expected size:', size);
    
    // Detect board
    const detected = detectBoardCorners(cv, image);
    const aligned = alignPhoto(image, detected);
    const warped = warpBoard(cv, image, aligned.corners, straightenedSide);
    
    console.log('Warped dimensions:', warped.width, 'x', warped.height);
    
    // Try locating the grid
    const grid = locateGrid(warped);
    console.log('Located grid:', grid);
    
    const read = readBoard(warped, size);
    console.log('Read size:', read.size);
    
    // Show detected vs expected
    console.log('\nDetected stones:');
    for (let y = 0; y < size; y++) {
      const row = read.samples[y].map(s => s.stone === 'black' ? 'B' : s.stone === 'white' ? 'W' : '.').join('');
      console.log(`Row ${y}: ${row}`);
    }
    
    console.log('\nExpected stones:');
    for (let y = 0; y < size; y++) {
      console.log(`Row ${y}: ${lines[y + 1]}`);
    }
  }, 60000);
});
