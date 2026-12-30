import type { InferenceSession } from 'onnxruntime-web';
import type { BoardSize, Stone } from '#lib/go/types';
import { locateGrid, type LocatedGrid } from '../grid/locate';
import { boardLayout, type CropCenter } from './classify';
import { sampleIntersection, type StoneSample } from './lightness';

export type { CropCenter };

export type StoneClass = 'empty' | 'black' | 'white';

export type StoneModelMeta = {
  inputSize: number;
  classes: StoneClass[];
  cropScale: number;
};

export type LoadedStoneModel = {
  session: InferenceSession;
  meta: StoneModelMeta;
};

type OrtModule = typeof import('onnxruntime-web/wasm');

const defaultMeta: StoneModelMeta = {
  inputSize: 32,
  classes: ['empty', 'black', 'white'],
  cropScale: 1
};

let loading: Promise<LoadedStoneModel> | null = null;

export function loadStoneModel(): Promise<LoadedStoneModel> {
  loading ??= createStoneModel().catch((error) => {
    loading = null;
    throw error;
  });
  return loading;
}

async function createStoneModel(): Promise<LoadedStoneModel> {
  const ort = await loadOrt();
  const [modelBytes, meta] = await Promise.all([readModelBytes(), readMeta()]);
  const session = await ort.InferenceSession.create(modelBytes, {
    executionProviders: ['wasm']
  });
  return { session, meta };
}

async function loadOrt(): Promise<OrtModule> {
  // Node uses the package's built-in wasm paths. The browser loads extern wasm
  // from <base>/models so the service worker caches it with stones.onnx.
  if (typeof document === 'undefined') {
    return (await import('onnxruntime-web')) as unknown as OrtModule;
  }
  const ort = await import('onnxruntime-web/wasm');
  ort.env.wasm.wasmPaths = modelUrl('models/');
  ort.env.wasm.numThreads = 1;
  return ort;
}

async function readModelBytes(): Promise<Uint8Array> {
  if (typeof document === 'undefined') {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const path = fileURLToPath(new URL('../../../../static/models/stones.onnx', import.meta.url));
    return new Uint8Array(readFileSync(path));
  }
  const response = await fetch(modelUrl('models/stones.onnx'));
  if (!response.ok) throw new Error('The stone model could not be loaded.');
  return new Uint8Array(await response.arrayBuffer());
}

async function readMeta(): Promise<StoneModelMeta> {
  if (typeof document === 'undefined') {
    const { readFileSync } = await import('node:fs');
    const { fileURLToPath } = await import('node:url');
    const path = fileURLToPath(new URL('../../../../static/models/stones.json', import.meta.url));
    return parseMeta(JSON.parse(readFileSync(path, 'utf8')));
  }
  const response = await fetch(modelUrl('models/stones.json'));
  if (!response.ok) throw new Error('The stone model metadata could not be loaded.');
  return parseMeta(await response.json());
}

/** Root-relative URL under the Vite/SvelteKit base path (trailing slash when path ends with /). */
function modelUrl(path: string): string {
  return `${import.meta.env.BASE_URL}${path}`;
}

function parseMeta(value: unknown): StoneModelMeta {
  if (!value || typeof value !== 'object') return defaultMeta;
  const record = value as Record<string, unknown>;
  const inputSize = Number(record.inputSize);
  const cropScale = Number(record.cropScale);
  const classes = Array.isArray(record.classes)
    ? (record.classes.filter(
        (entry): entry is StoneClass => entry === 'empty' || entry === 'black' || entry === 'white'
      ) as StoneClass[])
    : defaultMeta.classes;
  return {
    inputSize: Number.isFinite(inputSize) && inputSize > 0 ? inputSize : defaultMeta.inputSize,
    cropScale: Number.isFinite(cropScale) && cropScale > 0 ? cropScale : defaultMeta.cropScale,
    classes: classes.length === 3 ? classes : defaultMeta.classes
  };
}

export function cropIntersection(
  image: ImageData,
  center: CropCenter,
  spacing: number,
  inputSize = defaultMeta.inputSize,
  cropScale = defaultMeta.cropScale
): Float32Array {
  const side = Math.max(1, spacing * cropScale);
  const half = side / 2;
  const left = center.x - half;
  const top = center.y - half;
  const rgb = new Float32Array(3 * inputSize * inputSize);
  for (let y = 0; y < inputSize; y += 1) {
    for (let x = 0; x < inputSize; x += 1) {
      const srcX = left + ((x + 0.5) * side) / inputSize;
      const srcY = top + ((y + 0.5) * side) / inputSize;
      const [r, g, b] = sampleBilinear(image, srcX, srcY);
      const index = y * inputSize + x;
      rgb[index] = r / 255;
      rgb[inputSize * inputSize + index] = g / 255;
      rgb[2 * inputSize * inputSize + index] = b / 255;
    }
  }
  return rgb;
}

export function cropIntersectionRgb(
  image: ImageData,
  center: CropCenter,
  spacing: number,
  inputSize = defaultMeta.inputSize,
  cropScale = defaultMeta.cropScale
): Uint8ClampedArray {
  const floats = cropIntersection(image, center, spacing, inputSize, cropScale);
  const pixels = new Uint8ClampedArray(inputSize * inputSize * 4);
  const plane = inputSize * inputSize;
  for (let index = 0; index < plane; index += 1) {
    pixels[index * 4] = Math.round(floats[index] * 255);
    pixels[index * 4 + 1] = Math.round(floats[plane + index] * 255);
    pixels[index * 4 + 2] = Math.round(floats[2 * plane + index] * 255);
    pixels[index * 4 + 3] = 255;
  }
  return pixels;
}

export async function classifyCrops(
  model: LoadedStoneModel,
  crops: Float32Array[],
  features: ReturnType<typeof sampleIntersection>[]
): Promise<StoneSample[]> {
  if (crops.length === 0) return [];
  const { inputSize, classes } = model.meta;
  const plane = inputSize * inputSize;
  const batch = new Float32Array(crops.length * 3 * plane);
  for (let index = 0; index < crops.length; index += 1) {
    batch.set(crops[index], index * 3 * plane);
  }
  const ort = await loadOrt();
  const input = new ort.Tensor('float32', batch, [crops.length, 3, inputSize, inputSize]);
  const output = await model.session.run({ input });
  const logits = output.logits;
  const data = logits.data as Float32Array;
  const samples: StoneSample[] = [];
  for (let index = 0; index < crops.length; index += 1) {
    const offset = index * classes.length;
    const scores = Array.from(data.subarray(offset, offset + classes.length));
    const probs = softmax(scores);
    let best = 0;
    for (let classIndex = 1; classIndex < probs.length; classIndex += 1) {
      if (probs[classIndex] > probs[best]) best = classIndex;
    }
    samples.push({
      stone: classToStone(classes[best] ?? 'empty'),
      confidence: probs[best] ?? 0,
      features: features[index]
    });
  }
  return samples;
}

export async function predictBoard(
  model: LoadedStoneModel,
  image: ImageData,
  centers: CropCenter[][],
  spacing: number
): Promise<StoneSample[][]> {
  const crops: Float32Array[] = [];
  const features: ReturnType<typeof sampleIntersection>[] = [];
  for (let y = 0; y < centers.length; y += 1) {
    for (let x = 0; x < centers[y].length; x += 1) {
      const center = centers[y][x];
      crops.push(
        cropIntersection(image, center, spacing, model.meta.inputSize, model.meta.cropScale)
      );
      features.push(sampleIntersection(image, center, spacing, { inkAware: true }));
    }
  }
  const flat = await classifyCrops(model, crops, features);
  const rows: StoneSample[][] = [];
  let index = 0;
  for (let y = 0; y < centers.length; y += 1) {
    const row: StoneSample[] = [];
    for (let x = 0; x < centers[y].length; x += 1) {
      row.push(flat[index]);
      index += 1;
    }
    rows.push(row);
  }
  return rows;
}

export async function classifyBoardWithModel(
  image: ImageData,
  size: BoardSize,
  model: LoadedStoneModel,
  grid?: LocatedGrid
): Promise<StoneSample[][]> {
  const layout = boardLayout(image, size, grid);
  return predictBoard(model, image, layout.centers, layout.spacing);
}

export async function readBoardWithModel(
  image: ImageData,
  size: BoardSize,
  model: LoadedStoneModel
): Promise<{ size: BoardSize; samples: StoneSample[][] }> {
  const grid = locateGrid(image, undefined, { size });
  return {
    size,
    samples: await classifyBoardWithModel(
      image,
      size,
      model,
      grid?.size === size ? grid : undefined
    )
  };
}

function classToStone(label: StoneClass): Stone {
  if (label === 'black') return 'black';
  if (label === 'white') return 'white';
  return null;
}

function softmax(logits: number[]): number[] {
  const max = Math.max(...logits);
  const exps = logits.map((value) => Math.exp(value - max));
  const sum = exps.reduce((total, value) => total + value, 0);
  return exps.map((value) => value / sum);
}

function sampleBilinear(
  image: ImageData,
  x: number,
  y: number
): [number, number, number] {
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = x0 + 1;
  const y1 = y0 + 1;
  const tx = x - x0;
  const ty = y - y0;
  const c00 = rgbAt(image, x0, y0);
  const c10 = rgbAt(image, x1, y0);
  const c01 = rgbAt(image, x0, y1);
  const c11 = rgbAt(image, x1, y1);
  return [
    lerp(lerp(c00[0], c10[0], tx), lerp(c01[0], c11[0], tx), ty),
    lerp(lerp(c00[1], c10[1], tx), lerp(c01[1], c11[1], tx), ty),
    lerp(lerp(c00[2], c10[2], tx), lerp(c01[2], c11[2], tx), ty)
  ];
}

function rgbAt(image: ImageData, x: number, y: number): [number, number, number] {
  const clampedX = Math.max(0, Math.min(image.width - 1, x));
  const clampedY = Math.max(0, Math.min(image.height - 1, y));
  const index = (clampedY * image.width + clampedX) * 4;
  return [image.data[index], image.data[index + 1], image.data[index + 2]];
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}
