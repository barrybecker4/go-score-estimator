import { rgbAt } from '../pixels';

type Region = { left: number; top: number; right: number; bottom: number };

export function ridgeScores(image: ImageData, axis: 'x' | 'y', region?: Region): Float64Array {
  const length = axis === 'x' ? image.width : image.height;
  const scores = new Float64Array(length);
  const gap = Math.max(2, Math.round(Math.min(image.width, image.height) / 180));
  const limit = axis === 'x' ? image.width : image.height;
  const other = axis === 'x' ? image.height : image.width;

  for (let position = gap; position < limit - gap; position += 1) {
    let count = 0;
    for (let cross = 0; cross < other; cross += 1) {
      const center = axis === 'x' ? luma(image, position, cross) : luma(image, cross, position);
      const before =
        axis === 'x' ? luma(image, position - gap, cross) : luma(image, cross, position - gap);
      const after =
        axis === 'x' ? luma(image, position + gap, cross) : luma(image, cross, position + gap);
      const x = axis === 'x' ? position : cross;
      const y = axis === 'x' ? cross : position;
      const darker = Math.min(before, after);
      const brighter = Math.max(before, after);
      const contrast = darker - center;
      // Both neighbors have to be dark. One dark side is a stone edge, and
      // counting it pulls the grid off the line.
      const onDarkBoard = brighter < 32 && contrast >= 8 && contrast / darker > 0.18;
      if (
        ((before - center > 10 && after - center > 10) || onDarkBoard) &&
        center > 12 &&
        inRegion(region, x, y)
      ) {
        count += 1;
      }
    }
    scores[position] = count;
  }
  return scores;
}

// Carpet weave keeps the score high across a band. A grid line is a thin peak
// standing above that band.
export function thinPeaks(scores: Float64Array): Float64Array {
  const radius = Math.max(4, Math.round(scores.length / 80));
  const thinned = new Float64Array(scores.length);
  for (let index = 0; index < scores.length; index += 1) {
    const start = Math.max(0, index - radius);
    const end = Math.min(scores.length - 1, index + radius);
    let total = 0;
    let count = 0;
    for (let cursor = start; cursor <= end; cursor += 1) {
      if (Math.abs(cursor - index) <= 2) continue;
      total += scores[cursor];
      count += 1;
    }
    const baseline = count === 0 ? 0 : total / count;
    thinned[index] = Math.max(0, scores[index] - baseline);
  }
  return thinned;
}

export function smooth(values: Float64Array): Float64Array {
  const smoothed = new Float64Array(values.length);
  for (let index = 0; index < values.length; index += 1) {
    const before = values[Math.max(0, index - 1)];
    const after = values[Math.min(values.length - 1, index + 1)];
    smoothed[index] = (before + values[index] * 2 + after) / 4;
  }
  return smoothed;
}

function inRegion(region: Region | undefined, x: number, y: number): boolean {
  if (!region) return true;
  return x >= region.left && x <= region.right && y >= region.top && y <= region.bottom;
}

function luma(image: ImageData, x: number, y: number): number {
  const { red, green, blue } = rgbAt(image, x, y);
  return red * 0.2126 + green * 0.7152 + blue * 0.0722;
}
