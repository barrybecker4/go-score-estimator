import type { Stone } from '#lib/go/types';
import { rgbAt } from '../pixels';

export const lowContrast = 10;
export const confidentContrast = 20;

export type StoneFeatures = {
  lightness: number;
  contrast: number;
  coolness: number;
  // Lightness of the darkest part of the disk. A stone is dark there; a smudge is not.
  core?: number;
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
  const disk = colorValues(image, center, diskRadius);
  const lightness = median(disk.lightness);
  const surround = median(woodPocketValues(image, center, spacing));
  const coolDisk = colorValues(image, center, spacing * 0.2);
  return {
    lightness,
    contrast: lightness - surround,
    coolness: median(coolDisk.blue) - median(coolDisk.red),
    core: percentile(disk.lightness, 0.1)
  };
}

// Whites on beige paper can sit only a few steps above an empty intersection.
// Compare each crop with the paper in this photo: the paper is redder than a
// white stone, and a black stone is much darker than either.
export function readStones(features: StoneFeatures[]): StoneSample[] {
  const judged = features.map((feature) => judge(feature));
  const paper = features.filter(
    (feature) => feature.lightness > 40 && Math.abs(feature.contrast) < 20
  );
  // A crowded board has too few empty intersections to show the paper color.
  // The contrast test already separates stones there.
  if (paper.length < Math.max(4, features.length * 0.6)) return judged;
  const byCool = paper.slice().sort((left, right) => left.coolness - right.coolness);
  const redder = byCool.slice(0, Math.ceil(byCool.length / 2));
  const paperCool = median(redder.map((feature) => feature.coolness));
  const paperLight = median(redder.map((feature) => feature.lightness));
  // Beige card stock is much redder than wood. On wood, the cooler empty
  // intersections are lighting, not white stones.
  if (paperCool > -50) return judged;

  return features.map((feature, index) => {
    const fromPaper = stoneFromPaper(feature, paperLight, paperCool);
    const current = judged[index];
    if (fromPaper === current.stone) return current;
    // A bright edge of the card can sit just above the empty threshold while
    // staying as red as the paper. A white stone is cooler than that.
    if (
      current.stone === 'white' &&
      current.confidence < 0.72 &&
      feature.coolness < paperCool + 30
    ) {
      return { stone: null, confidence: 0.92, features: feature };
    }
    if (current.stone === 'white') return current;
    if (!current.stone && fromPaper === 'white') {
      return {
        stone: 'white',
        confidence: separationConfidence(feature, paperLight, paperCool),
        features: feature
      };
    }
    if (
      current.stone === 'black' &&
      fromPaper !== 'black' &&
      current.confidence < 0.72 &&
      nearPaper(feature, paperLight, paperCool)
    ) {
      return { stone: null, confidence: 0.55, features: feature };
    }
    return current;
  });
}

export function judge(features: StoneFeatures): StoneSample {
  const magnitude = Math.abs(features.contrast);
  if (magnitude < lowContrast) return { stone: null, confidence: 0.92, features };
  // A black stone is dark in its center. A stain that only darkens part of the
  // intersection leaves the darkest tenth of the disk closer to the paper.
  if (
    features.contrast < 0 &&
    features.core !== undefined &&
    features.core > 16 &&
    features.lightness > 40
  ) {
    return { stone: null, confidence: 0.65, features };
  }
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

function percentile(values: number[], fraction: number): number {
  if (values.length === 0) return 0;
  const sorted = values.slice().sort((left, right) => left - right);
  const index = Math.min(sorted.length - 1, Math.floor(fraction * (sorted.length - 1)));
  return sorted[index];
}

function stoneFromPaper(feature: StoneFeatures, paperLight: number, paperCool: number): Stone {
  if (feature.lightness < paperLight - 25) return 'black';
  if (feature.coolness > paperCool + 30 && feature.lightness > paperLight - 8) return 'white';
  return null;
}

function nearPaper(feature: StoneFeatures, paperLight: number, paperCool: number): boolean {
  return feature.lightness > paperLight - 18 && feature.coolness < paperCool + 30;
}

function separationConfidence(
  feature: StoneFeatures,
  paperLight: number,
  paperCool: number
): number {
  const lightnessGap = feature.lightness - (paperLight - 8);
  const coolGap = feature.coolness - (paperCool + 15);
  const darkGap = paperLight - 25 - feature.lightness;
  return clamp(Math.max(lightnessGap, coolGap, darkGap, 8) / 24);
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

function colorValues(
  image: ImageData,
  center: { x: number; y: number },
  radius: number
): { lightness: number[]; red: number[]; blue: number[] } {
  const lightness: number[] = [];
  const red: number[] = [];
  const blue: number[] = [];
  const minX = Math.max(0, Math.floor(center.x - radius));
  const maxX = Math.min(image.width - 1, Math.ceil(center.x + radius));
  const minY = Math.max(0, Math.floor(center.y - radius));
  const maxY = Math.min(image.height - 1, Math.ceil(center.y + radius));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      if (Math.hypot(x - center.x, y - center.y) > radius) continue;
      const pixel = rgbAt(image, x, y);
      red.push(pixel.red);
      blue.push(pixel.blue);
      lightness.push(rgbLightness(pixel.red, pixel.green, pixel.blue));
    }
  }
  return { lightness, red, blue };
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
