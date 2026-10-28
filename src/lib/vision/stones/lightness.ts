import type { Stone } from '#lib/go/types';
import { rgbAt } from '../pixels';

export const lowContrast = 10;
export const confidentContrast = 20;

export type StoneFeatures = {
  lightness: number;
  contrast: number;
};

export type StoneSample = {
  stone: Stone;
  confidence: number;
  features: StoneFeatures;
};

export function sampleIntersection(
  image: ImageData,
  center: { x: number; y: number },
  spacing: number
): StoneFeatures {
  const diskRadius = spacing * 0.26;
  const lightness = median(lightnessValues(image, center, 0, diskRadius));
  const surround = median(woodPocketValues(image, center, spacing));
  return {
    lightness,
    contrast: lightness - surround
  };
}

export function judge(features: StoneFeatures): StoneSample {
  const magnitude = Math.abs(features.contrast);
  if (magnitude < lowContrast) return { stone: null, confidence: 0.92, features };
  return {
    stone: features.contrast < 0 ? 'black' : 'white',
    confidence: clamp((magnitude - lowContrast) / (confidentContrast - lowContrast)),
    features
  };
}

export function rgbLightness(red: number, green: number, blue: number): number {
  const channel = (value: number) => {
    const scaled = value / 255;
    return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  const y = channel(red) * 0.2126 + channel(green) * 0.7152 + channel(blue) * 0.0722;
  const f = y > 0.008856 ? Math.cbrt(y) : 7.787 * y + 16 / 116;
  return 116 * f - 16;
}

export function median(values: number[]): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((left, right) => left - right);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 1 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
}

function woodPocketValues(
  image: ImageData,
  center: { x: number; y: number },
  spacing: number
): number[] {
  const offset = (spacing * 0.62) / Math.SQRT2;
  const radius = spacing * 0.08;
  const values: number[] = [];
  for (const horizontal of [-1, 1]) {
    for (const vertical of [-1, 1]) {
      values.push(
        ...lightnessValues(
          image,
          { x: center.x + horizontal * offset, y: center.y + vertical * offset },
          0,
          radius
        )
      );
    }
  }
  return values;
}

function lightnessValues(
  image: ImageData,
  center: { x: number; y: number },
  inner: number,
  outer: number
): number[] {
  const values: number[] = [];
  const minX = Math.max(0, Math.floor(center.x - outer));
  const maxX = Math.min(image.width - 1, Math.ceil(center.x + outer));
  const minY = Math.max(0, Math.floor(center.y - outer));
  const maxY = Math.min(image.height - 1, Math.ceil(center.y + outer));

  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const distance = Math.hypot(x - center.x, y - center.y);
      if (distance < inner || distance > outer) continue;
      values.push(lightnessAt(image, x, y));
    }
  }
  return values;
}

function lightnessAt(image: ImageData, x: number, y: number): number {
  const { red, green, blue } = rgbAt(image, x, y);
  return rgbLightness(red, green, blue);
}

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}
