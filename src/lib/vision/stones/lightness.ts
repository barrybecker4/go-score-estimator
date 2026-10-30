import type { Stone } from '#lib/go/types';
import { rgbAt } from '../pixels';

export const lowContrast = 10;
export const confidentContrast = 20;

export type LabColor = { l: number; a: number; b: number };

export type StoneFeatures = {
  lightness: number;
  contrast: number;
  coolness: number;
  lab?: LabColor;
  wood?: LabColor;
  pockets?: LabColor[];
  deltaL?: number;
  deltaChroma?: number;
  // False when the ring is stone-colored in only some quadrants, as with a grid line or a smudge.
  uniform?: boolean;
};

export type StoneSample = {
  stone: Stone;
  confidence: number;
  features: StoneFeatures;
};

type RingSample = LabColor & {
  red: number;
  green: number;
  blue: number;
  quadrant: number;
};

const ringInner = 0.16;
const ringOuter = 0.3;

export function sampleIntersection(
  image: ImageData,
  center: { x: number; y: number },
  spacing: number
): StoneFeatures {
  const ring = withoutGlare(ringSamples(image, center, spacing));
  const pockets = pocketLabs(image, center, spacing);
  const lab = medianLab(ring);
  const wood = medianLab(pockets);
  return {
    lightness: lab.l,
    contrast: lab.l - wood.l,
    coolness: median(ring.map((sample) => sample.blue)) - median(ring.map((sample) => sample.red)),
    lab,
    wood,
    pockets,
    uniform: ringIsUniform(ring, wood.l)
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
  // Quadrant uniformity stays on the features for clustering. Blanking every
  // uneven ring under contrast 20 removes more real stones than smudges.
  return {
    stone: features.contrast < 0 ? 'black' : 'white',
    confidence: clamp((magnitude - lowContrast) / (confidentContrast - lowContrast)),
    features
  };
}

export function rgbToLab(red: number, green: number, blue: number): LabColor {
  const channel = (value: number) => {
    const scaled = value / 255;
    return scaled <= 0.04045 ? scaled / 12.92 : ((scaled + 0.055) / 1.055) ** 2.4;
  };
  const r = channel(red);
  const g = channel(green);
  const b = channel(blue);
  const x = (r * 0.4124564 + g * 0.3575761 + b * 0.1804375) / 0.95047;
  const y = r * 0.2126729 + g * 0.7151522 + b * 0.072175;
  const z = (r * 0.0193339 + g * 0.119192 + b * 0.9503041) / 1.08883;
  const f = (t: number) => (t > 0.008856 ? Math.cbrt(t) : 7.787 * t + 16 / 116);
  const fx = f(x);
  const fy = f(y);
  const fz = f(z);
  return { l: 116 * fy - 16, a: 500 * (fx - fy), b: 200 * (fy - fz) };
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

function ringSamples(
  image: ImageData,
  center: { x: number; y: number },
  spacing: number
): RingSample[] {
  const inner = spacing * ringInner;
  const outer = spacing * ringOuter;
  if (spacing < 22) return bilinearRing(image, center, spacing);
  return pixelRing(image, center, inner, outer);
}

function pixelRing(
  image: ImageData,
  center: { x: number; y: number },
  inner: number,
  outer: number
): RingSample[] {
  const samples: RingSample[] = [];
  const minX = Math.max(0, Math.floor(center.x - outer));
  const maxX = Math.min(image.width - 1, Math.ceil(center.x + outer));
  const minY = Math.max(0, Math.floor(center.y - outer));
  const maxY = Math.min(image.height - 1, Math.ceil(center.y + outer));
  for (let y = minY; y <= maxY; y += 1) {
    for (let x = minX; x <= maxX; x += 1) {
      const dx = x - center.x;
      const dy = y - center.y;
      const distance = Math.hypot(dx, dy);
      if (distance < inner || distance > outer) continue;
      samples.push(ringSample(rgbAt(image, x, y), Math.atan2(dy, dx)));
    }
  }
  return samples;
}

// A small grid makes the ring only a pixel or two wide, so integer pixels fall
// in the center or on a grid line. Two radii inside the ring avoid both.
function bilinearRing(
  image: ImageData,
  center: { x: number; y: number },
  spacing: number
): RingSample[] {
  const samples: RingSample[] = [];
  for (const radius of [spacing * 0.22, spacing * 0.28]) {
    for (let step = 0; step < 12; step += 1) {
      const angle = (Math.PI * 2 * (step + 0.5)) / 12;
      const pixel = bilinearRgb(
        image,
        center.x + Math.cos(angle) * radius,
        center.y + Math.sin(angle) * radius
      );
      if (pixel) samples.push(ringSample(pixel, angle));
    }
  }
  return samples;
}

function pocketLabs(
  image: ImageData,
  center: { x: number; y: number },
  spacing: number
): LabColor[] {
  // Center of the square between four intersections. Closer in, the sample
  // lands on a stone that fills its intersection and the contrast collapses.
  const offset = spacing * 0.5;
  const radius = spacing * 0.08;
  const pockets: LabColor[] = [];
  for (const horizontal of [-1, 1]) {
    for (const vertical of [-1, 1]) {
      const samples = pixelRing(
        image,
        { x: center.x + horizontal * offset, y: center.y + vertical * offset },
        0,
        radius
      );
      if (samples.length > 0) pockets.push(medianLab(samples));
    }
  }
  return pockets;
}

function withoutGlare(samples: RingSample[]): RingSample[] {
  const kept = samples.filter(
    (sample) => sample.red <= 250 && sample.green <= 250 && sample.blue <= 250
  );
  if (kept.length === 0 || kept.length < samples.length * 0.4) return samples;
  return kept;
}

function ringIsUniform(samples: RingSample[], woodL: number): boolean {
  if (samples.length === 0) return false;
  const delta = median(samples.map((sample) => sample.l)) - woodL;
  if (Math.abs(delta) < 8) return true;
  for (let quadrant = 0; quadrant < 4; quadrant += 1) {
    const values = samples
      .filter((sample) => sample.quadrant === quadrant)
      .map((sample) => sample.l);
    if (values.length === 0) return false;
    const quadrantDelta = median(values) - woodL;
    // A quadrant counts when it leaves the wood, even if it is lighter than the rest of the stone.
    if (Math.sign(quadrantDelta) !== Math.sign(delta) || Math.abs(quadrantDelta) < 8) return false;
  }
  return true;
}

function medianLab(samples: LabColor[]): LabColor {
  if (samples.length === 0) return { l: 0, a: 0, b: 0 };
  return {
    l: median(samples.map((sample) => sample.l)),
    a: median(samples.map((sample) => sample.a)),
    b: median(samples.map((sample) => sample.b))
  };
}

function ringSample(
  pixel: { red: number; green: number; blue: number },
  angle: number
): RingSample {
  const turned = (angle + Math.PI * 2) % (Math.PI * 2);
  return {
    ...rgbToLab(pixel.red, pixel.green, pixel.blue),
    red: pixel.red,
    green: pixel.green,
    blue: pixel.blue,
    quadrant: Math.min(3, Math.floor(turned / (Math.PI / 2)))
  };
}

function bilinearRgb(
  image: ImageData,
  x: number,
  y: number
): { red: number; green: number; blue: number } | null {
  if (x < 0 || y < 0 || x > image.width - 1 || y > image.height - 1) return null;
  const x0 = Math.floor(x);
  const y0 = Math.floor(y);
  const x1 = Math.min(image.width - 1, x0 + 1);
  const y1 = Math.min(image.height - 1, y0 + 1);
  const tx = x - x0;
  const ty = y - y0;
  const blend = (channel: 'red' | 'green' | 'blue') => {
    const top = rgbAt(image, x0, y0)[channel] * (1 - tx) + rgbAt(image, x1, y0)[channel] * tx;
    const bottom = rgbAt(image, x0, y1)[channel] * (1 - tx) + rgbAt(image, x1, y1)[channel] * tx;
    return top * (1 - ty) + bottom * ty;
  };
  return { red: blend('red'), green: blend('green'), blue: blend('blue') };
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

function clamp(value: number): number {
  return Math.min(1, Math.max(0, value));
}
