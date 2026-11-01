// @vitest-environment node

import { readFileSync } from 'node:fs';
import { inflateSync } from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { beforeAll, describe, expect, it } from 'vitest';
import { ensureImageData } from '../photo-fixtures';
import {
  cropIntersection,
  cropIntersectionRgb,
  loadStoneModel,
  type LoadedStoneModel,
  type StoneClass
} from './model';

const goldenDir = fileURLToPath(
  new URL('../../../../tests/fixtures/stones/golden', import.meta.url)
);

let model: LoadedStoneModel;

beforeAll(async () => {
  ensureImageData();
  model = await loadStoneModel();
}, 30000);

describe('cropIntersection', () => {
  it('keeps a drawn stone color at the crop center', () => {
    const side = 64;
    const image = blank(side, [210, 164, 90]);
    disk(image, 32, 32, 12, [20, 20, 24]);
    const rgb = cropIntersectionRgb(image, { x: 32, y: 32 }, 32, 32, 1);
    const center = (16 * 32 + 16) * 4;
    expect(rgb[center]).toBeLessThan(60);
    expect(rgb[center + 1]).toBeLessThan(60);
    expect(rgb[center + 2]).toBeLessThan(60);
  });

  it('writes NCHW floats in 0..1', () => {
    const image = blank(40, [255, 128, 0]);
    const floats = cropIntersection(image, { x: 20, y: 20 }, 20, 8, 1);
    expect(floats.length).toBe(3 * 8 * 8);
    expect(Math.max(...floats)).toBeLessThanOrEqual(1);
    expect(Math.min(...floats)).toBeGreaterThanOrEqual(0);
    expect(floats[0]).toBeCloseTo(1, 2);
    expect(floats[8 * 8]).toBeCloseTo(128 / 255, 2);
    expect(floats[2 * 8 * 8]).toBeCloseTo(0, 2);
  });
});

describe('stone model golden patches', () => {
  it('classifies each golden crop as labeled', async () => {
    const labels = JSON.parse(readFileSync(`${goldenDir}/labels.json`, 'utf8')) as {
      file: string;
      class: StoneClass;
    }[];
    for (const entry of labels) {
      const png = decodePng(readFileSync(`${goldenDir}/${entry.file}`));
      const floats = imageToNchw(png);
      const ort = await import('onnxruntime-web/wasm');
      const input = new ort.Tensor('float32', floats, [
        1,
        3,
        model.meta.inputSize,
        model.meta.inputSize
      ]);
      const output = await model.session.run({ input });
      const logits = Array.from(output.logits.data as Float32Array);
      const best = logits.indexOf(Math.max(...logits));
      expect(model.meta.classes[best]).toBe(entry.class);
    }
  });
});

function blank(side: number, color: [number, number, number]): ImageData {
  const data = new Uint8ClampedArray(side * side * 4);
  for (let index = 0; index < side * side; index += 1) {
    data[index * 4] = color[0];
    data[index * 4 + 1] = color[1];
    data[index * 4 + 2] = color[2];
    data[index * 4 + 3] = 255;
  }
  return new ImageData(data, side, side);
}

function disk(
  image: ImageData,
  centerX: number,
  centerY: number,
  radius: number,
  color: [number, number, number]
) {
  for (let y = 0; y < image.height; y += 1) {
    for (let x = 0; x < image.width; x += 1) {
      if ((x - centerX) ** 2 + (y - centerY) ** 2 > radius * radius) continue;
      const offset = (y * image.width + x) * 4;
      image.data[offset] = color[0];
      image.data[offset + 1] = color[1];
      image.data[offset + 2] = color[2];
    }
  }
}

function imageToNchw(image: ImageData): Float32Array {
  const plane = image.width * image.height;
  const out = new Float32Array(3 * plane);
  for (let index = 0; index < plane; index += 1) {
    out[index] = image.data[index * 4] / 255;
    out[plane + index] = image.data[index * 4 + 1] / 255;
    out[2 * plane + index] = image.data[index * 4 + 2] / 255;
  }
  return out;
}

function decodePng(buffer: Buffer): ImageData {
  if (buffer.subarray(0, 8).toString('hex') !== '89504e470d0a1a0a') {
    throw new Error('not a png');
  }
  let offset = 8;
  let width = 0;
  let height = 0;
  const parts: Buffer[] = [];
  while (offset + 8 <= buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
    } else if (type === 'IDAT') parts.push(data);
    else if (type === 'IEND') break;
    offset += 12 + length;
  }
  const inflated = inflateSync(Buffer.concat(parts));
  const stride = width * 4;
  const pixels = new Uint8ClampedArray(width * height * 4);
  let source = 0;
  const previous = Buffer.alloc(stride);
  const current = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = inflated[source];
    source += 1;
    inflated.copy(current, 0, source, source + stride);
    source += stride;
    for (let index = 0; index < stride; index += 1) {
      const left = index >= 4 ? current[index - 4] : 0;
      const up = previous[index];
      const upLeft = index >= 4 ? previous[index - 4] : 0;
      let value = current[index];
      if (filter === 1) value = (value + left) & 255;
      else if (filter === 2) value = (value + up) & 255;
      else if (filter === 3) value = (value + Math.floor((left + up) / 2)) & 255;
      else if (filter === 4) {
        const p = left + up - upLeft;
        const pa = Math.abs(p - left);
        const pb = Math.abs(p - up);
        const pc = Math.abs(p - upLeft);
        value = (value + (pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft)) & 255;
      }
      current[index] = value;
      pixels[y * stride + index] = value;
    }
    current.copy(previous);
  }
  return new ImageData(pixels, width, height);
}
