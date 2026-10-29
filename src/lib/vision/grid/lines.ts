export function dominantSpacing(scores: Float64Array): { spacing: number; quality: number } | null {
  const peaks = spacingPeaks(scores, 0.85);
  return peaks[0] ?? null;
}

// Every local period that is nearly as strong as the best one. A stone column
// can outrank the grid on one axis; the other axis still has the real period.
export function spacingPeaks(
  scores: Float64Array,
  floor = 0.7
): { spacing: number; quality: number }[] {
  const correlation = autocorrelation(scores);
  if (correlation[0] <= 0) return [];
  const low = Math.max(4, Math.floor(scores.length / 40));
  const high = Math.max(low + 1, Math.floor(scores.length / 7));
  let peak = 0;
  for (let lag = low; lag <= high; lag += 1) peak = Math.max(peak, correlation[lag]);
  if (peak <= 0) return [];

  const peaks: { spacing: number; quality: number }[] = [];
  for (let lag = low + 1; lag < high; lag += 1) {
    const localPeak =
      correlation[lag] >= correlation[lag - 1] && correlation[lag] >= correlation[lag + 1];
    if (!localPeak || correlation[lag] < peak * floor) continue;
    peaks.push({
      spacing: refinePeak(correlation, lag),
      quality: correlation[lag] / correlation[0]
    });
  }
  return peaks.sort((left, right) => left.spacing - right.spacing);
}

export function peakNear(scores: Float64Array, target: number): number | null {
  return peaksNear(scores, target)[0] ?? null;
}

// Local periods near the other axis. The strongest autocorrelation bump is not
// always the grid: a side lobe a few pixels away can outrank it when stones
// cover the lines. Callers can tell those apart by where the intersections fall.
export function peaksNear(scores: Float64Array, target: number): number[] {
  const correlation = autocorrelation(scores);
  if (correlation[0] <= 0) return [];
  const window = Math.max(3, Math.round(target * 0.12));
  const start = Math.max(1, Math.round(target) - window);
  const end = Math.min(correlation.length - 2, Math.round(target) + window);
  const peaks: { lag: number; value: number }[] = [];
  for (let lag = start; lag <= end; lag += 1) {
    const localPeak =
      correlation[lag] >= correlation[lag - 1] && correlation[lag] >= correlation[lag + 1];
    if (!localPeak || correlation[lag] < correlation[0] * 0.06) continue;
    peaks.push({ lag, value: correlation[lag] });
  }
  const strongest = Math.max(0, ...peaks.map((peak) => peak.value));
  if (strongest < correlation[0] * 0.08) return [];
  return peaks
    .filter((peak) => peak.value >= strongest * 0.8)
    .sort((left, right) => right.value - left.value)
    .map((peak) => refinePeak(correlation, peak.lag));
}

export function refineLines(
  scores: Float64Array,
  offset: number,
  count: number,
  spacing: number
): number[] {
  const evenSpacing = Array.from({ length: count }, (_, index) => offset + index * spacing);
  const window = spacing * 0.35;
  const samples: { index: number; position: number; weight: number }[] = [];
  for (let index = 0; index < count; index += 1) {
    const predicted = offset + index * spacing;
    const start = Math.max(0, Math.round(predicted - window));
    const end = Math.min(scores.length - 1, Math.round(predicted + window));
    let position = predicted;
    let weight = -1;
    for (let cursor = start; cursor <= end; cursor += 1) {
      if (scores[cursor] > weight) {
        weight = scores[cursor];
        position = cursor;
      }
    }
    if (weight > 0) samples.push({ index, position, weight });
  }
  if (samples.length < count * 0.6) return evenSpacing;

  let weightSum = 0;
  let indexSum = 0;
  let positionSum = 0;
  let indexSquare = 0;
  let indexPosition = 0;
  for (const sample of samples) {
    weightSum += sample.weight;
    indexSum += sample.weight * sample.index;
    positionSum += sample.weight * sample.position;
    indexSquare += sample.weight * sample.index * sample.index;
    indexPosition += sample.weight * sample.index * sample.position;
  }
  const denominator = weightSum * indexSquare - indexSum * indexSum;
  if (denominator === 0 || weightSum === 0) return evenSpacing;
  const step = (weightSum * indexPosition - indexSum * positionSum) / denominator;
  const start = (positionSum - step * indexSum) / weightSum;
  const end = start + (count - 1) * step;
  if (
    step < spacing * 0.85 ||
    step > spacing * 1.15 ||
    start < -spacing ||
    end > scores.length - 1 + spacing
  ) {
    return evenSpacing;
  }
  return Array.from({ length: count }, (_, index) => start + index * step);
}

export function fitLines(
  scores: Float64Array,
  count: number,
  spacing: number,
  sampleWindow = 0
): { offset: number; score: number } | null {
  const span = (count - 1) * spacing;
  const maxOffset = scores.length - 1 - span;
  if (maxOffset < 0) return null;
  const window = Math.max(0, Math.round(spacing * sampleWindow));
  const peakAt = (position: number) => {
    const center = Math.round(position);
    let best = 0;
    for (let cursor = center - window; cursor <= center + window; cursor += 1) {
      if (cursor < 0 || cursor >= scores.length) continue;
      best = Math.max(best, scores[cursor]);
    }
    return best;
  };
  const candidates: { offset: number; score: number; first: number; last: number }[] = [];
  for (let offset = 0; offset <= maxOffset + 0.001; offset += 0.5) {
    let total = 0;
    let first = 0;
    let last = 0;
    for (let index = 0; index < count; index += 1) {
      const score = peakAt(offset + index * spacing);
      total += score;
      if (index === 0) first = score;
      if (index === count - 1) last = score;
    }
    const score = total / count;
    candidates.push({ offset, score, first, last });
  }
  const support = (candidate: (typeof candidates)[number]) => {
    const floor = candidate.score * 0.35;
    const edgeVisible = candidate.first >= floor || candidate.last >= floor;
    const left = candidate.offset;
    const right = scores.length - 1 - (candidate.offset + span);
    const centered = Math.abs(left - right) <= spacing * 2;
    // One hidden edge is a stone-covered line. A comb shoved into one side,
    // or with both edges empty, is a smaller board inside the frame.
    if (edgeVisible && centered) return candidate.score;
    return candidate.score * 0.25;
  };
  const best = candidates.reduce((bestScore, candidate) =>
    support(candidate) > support(bestScore) ? candidate : bestScore
  );
  const bestSupport = support(best);
  const balanced = candidates
    .filter((candidate) => support(candidate) >= bestSupport * 0.88)
    .sort((left, right) => {
      const imbalance = (offset: number) =>
        Math.abs(offset - (scores.length - 1 - (offset + span)));
      return imbalance(left.offset) - imbalance(right.offset) || support(right) - support(left);
    })[0];
  if (!balanced) return null;
  const imbalance = (offset: number) => Math.abs(offset - (scores.length - 1 - (offset + span)));
  const chosen = imbalance(best.offset) - imbalance(balanced.offset) >= spacing ? balanced : best;
  return { offset: chosen.offset, score: support(chosen) };
}

function autocorrelation(values: Float64Array): Float64Array {
  let mean = 0;
  for (const value of values) mean += value;
  mean /= values.length;
  const centered = new Float64Array(values.length);
  for (let index = 0; index < values.length; index += 1) centered[index] = values[index] - mean;

  const correlation = new Float64Array(values.length);
  for (let lag = 0; lag < values.length; lag += 1) {
    let sum = 0;
    for (let index = 0; index < values.length - lag; index += 1) {
      sum += centered[index] * centered[index + lag];
    }
    correlation[lag] = sum;
  }
  return correlation;
}

function refinePeak(correlation: Float64Array, lag: number): number {
  if (lag <= 0 || lag >= correlation.length - 1) return lag;
  const left = correlation[lag - 1];
  const mid = correlation[lag];
  const right = correlation[lag + 1];
  const denominator = left - 2 * mid + right;
  if (denominator === 0) return lag;
  return lag + Math.max(-0.5, Math.min(0.5, (0.5 * (left - right)) / denominator));
}
