import type { Stone } from '#lib/go/types';
import { rgbAt } from '../pixels';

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
  radius: number;
};

const ringInner = 0.16;
const ringOuter = 0.3;

export function sampleIntersection(
  image: ImageData,
  center: { x: number; y: number },
  spacing: number,
  options?: { inkAware?: boolean }
): StoneFeatures {
  const raw = withoutGlare(ringSamples(image, center, spacing));
  // Ink cleaning changes contrast enough to move the lattice phase, so only the
  // stone classifier asks for it.
  const cleaned = options?.inkAware ? stoneBodyRing(raw) : raw;
  const ring = cleaned.length > 0 ? cleaned : raw;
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
      samples.push(ringSample(rgbAt(image, x, y), Math.atan2(dy, dx), distance));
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
      if (pixel) samples.push(ringSample(pixel, angle, radius));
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

// A printed move number sits near the center. Drop a quadrant that disagrees
// with the others, and when the ring is strongly bimodal keep the outer-mode
// samples that sit on the stone body.
function stoneBodyRing(samples: RingSample[]): RingSample[] {
  if (samples.length === 0) return samples;
  const withoutInk = dropDisagreeingQuadrants(samples);
  if (withoutInk.length < samples.length) return preferOuterRing(withoutInk);
  return preferOuterRing(samples, 28);
}

function dropDisagreeingQuadrants(samples: RingSample[]): RingSample[] {
  const levels = [0, 1, 2, 3].map((quadrant) => {
    const values = samples
      .filter((sample) => sample.quadrant === quadrant)
      .map((sample) => sample.l);
    return values.length === 0 ? null : median(values);
  });
  const present = levels.filter((level): level is number => level !== null);
  if (present.length < 3) return samples;
  const boardLevel = median(present);
  const kept = samples.filter((sample) => {
    const level = levels[sample.quadrant];
    return level !== null && Math.abs(level - boardLevel) <= 25;
  });
  return kept.length >= samples.length * 0.35 ? kept : samples;
}

function preferOuterRing(samples: RingSample[], minGap = 18): RingSample[] {
  if (samples.length < 8) return samples;
  const levels = samples.map((sample) => sample.l).sort((left, right) => left - right);
  const low = median(levels.slice(0, Math.ceil(levels.length / 2)));
  const high = median(levels.slice(Math.floor(levels.length / 2)));
  // Ink and stone body form two lightness clumps. A soft shade gradient does not.
  if (high - low < minGap) return samples;
  const outermost = samples
    .slice()
    .sort((left, right) => right.radius - left.radius)
    .slice(0, Math.max(4, Math.floor(samples.length / 4)));
  const outerL = median(outermost.map((sample) => sample.l));
  const mode = Math.abs(outerL - high) <= Math.abs(outerL - low) ? high : low;
  const other = mode === high ? low : high;
  const kept = samples.filter(
    (sample) => Math.abs(sample.l - mode) <= Math.abs(sample.l - other)
  );
  return kept.length >= samples.length * 0.25 ? kept : samples;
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
  angle: number,
  radius: number
): RingSample {
  const turned = (angle + Math.PI * 2) % (Math.PI * 2);
  return {
    ...rgbToLab(pixel.red, pixel.green, pixel.blue),
    red: pixel.red,
    green: pixel.green,
    blue: pixel.blue,
    quadrant: Math.min(3, Math.floor(turned / (Math.PI / 2))),
    radius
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
