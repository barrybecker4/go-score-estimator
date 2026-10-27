import type { CV, Mat } from '@techstark/opencv-js';
import opencvUrl from '@techstark/opencv-js/dist/opencv.js?url';

type Disposable = { delete(): void };

let loading: Promise<CV> | null = null;

export function loadOpenCv(): Promise<CV> {
  loading ??= loadOpenCvScript();
  return loading;
}

export function usingMats<T>(
  work: (track: <TMat extends Disposable>(value: TMat) => TMat) => T
): T {
  const mats: Disposable[] = [];
  try {
    return work((value) => {
      mats.push(value);
      return value;
    });
  } finally {
    for (const mat of mats.reverse()) mat.delete();
  }
}

export function readPointPairs(mat: Mat): { x: number; y: number }[] {
  const values = mat.data32S;
  const points = [];
  for (let index = 0; index < values.length; index += 2) {
    points.push({ x: values[index], y: values[index + 1] });
  }
  return points;
}

function loadOpenCvScript(): Promise<CV> {
  if (typeof document === 'undefined') return loadOpenCvModule();

  return new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = opencvUrl;
    script.async = true;
    script.onload = () => {
      const created = (globalThis as unknown as { cv?: Promise<CV> }).cv;
      if (!created) {
        loading = null;
        reject(new Error('The image tools could not be loaded.'));
        return;
      }
      created.then(resolve, (error: unknown) => {
        loading = null;
        reject(error instanceof Error ? error : new Error('The image tools could not be loaded.'));
      });
    };
    script.onerror = () => {
      loading = null;
      reject(new Error('The image tools could not be loaded.'));
    };
    document.head.appendChild(script);
  });
}

async function loadOpenCvModule(): Promise<CV> {
  const imported = await import('@techstark/opencv-js');
  return await (imported.default as unknown as Promise<CV>);
}
