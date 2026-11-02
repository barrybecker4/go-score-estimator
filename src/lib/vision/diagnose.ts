import type { BoardSize, Stone } from '#lib/go/types';

export type StoneCounts = {
  total: number;
  correct: number;
  falsePositive: number;
  falseNegative: number;
  swap: number;
};

export type ShiftScore = {
  shiftX: number;
  shiftY: number;
  overlap: number;
  correct: number;
  accuracy: number;
  counts: StoneCounts;
};

export type GridStage = 'not-found' | 'size-mismatch' | 'aligned' | 'shifted';

export type FixtureDiagnosis = {
  name: string;
  found: boolean;
  expectedSize: BoardSize;
  detectedSize: BoardSize | null;
  sizeMatched: boolean;
  grid: GridStage;
  shiftX: number;
  shiftY: number;
  accuracy: number | null;
  residualAccuracy: number | null;
  counts: StoneCounts | null;
  cnnResidualAccuracy: number | null;
  cnnCounts: StoneCounts | null;
};

// A one-row slide on a crowded board removes most mismatches. A handful of
// misread stones does not, so the shift has to be both large and clean.
const minShiftCoverage = 0.75;
const minShiftAccuracy = 0.8;
const minMismatchDrop = 8;

export function stoneCounts(
  actual: readonly (readonly Stone[])[],
  expected: readonly (readonly Stone[])[],
  shiftX = 0,
  shiftY = 0
): StoneCounts {
  const counts: StoneCounts = {
    total: 0,
    correct: 0,
    falsePositive: 0,
    falseNegative: 0,
    swap: 0
  };
  for (let y = 0; y < expected.length; y += 1) {
    for (let x = 0; x < expected[y].length; x += 1) {
      const read = at(actual, x + shiftX, y + shiftY);
      if (read === undefined) continue;
      counts.total += 1;
      const wanted = expected[y][x];
      if (read === wanted) counts.correct += 1;
      else if (wanted === null) counts.falsePositive += 1;
      else if (read === null) counts.falseNegative += 1;
      else counts.swap += 1;
    }
  }
  return counts;
}

export function scoreShift(
  actual: readonly (readonly Stone[])[],
  expected: readonly (readonly Stone[])[],
  shiftX: number,
  shiftY: number
): ShiftScore {
  const counts = stoneCounts(actual, expected, shiftX, shiftY);
  return {
    shiftX,
    shiftY,
    overlap: counts.total,
    correct: counts.correct,
    accuracy: counts.total === 0 ? 0 : counts.correct / counts.total,
    counts
  };
}

export function bestShift(
  actual: readonly (readonly Stone[])[],
  expected: readonly (readonly Stone[])[],
  maxShift = 2
): { zero: ShiftScore; chosen: ShiftScore; shifted: boolean } {
  const zero = scoreShift(actual, expected, 0, 0);
  let chosen = zero;
  for (let shiftY = -maxShift; shiftY <= maxShift; shiftY += 1) {
    for (let shiftX = -maxShift; shiftX <= maxShift; shiftX += 1) {
      if (shiftX === 0 && shiftY === 0) continue;
      const score = scoreShift(actual, expected, shiftX, shiftY);
      if (betterShift(score, chosen, zero)) chosen = score;
    }
  }
  const dropped =
    zero.counts.total - zero.counts.correct - (chosen.counts.total - chosen.counts.correct);
  const shifted =
    chosen !== zero &&
    zero.counts.total > 0 &&
    chosen.overlap >= zero.counts.total * minShiftCoverage &&
    chosen.accuracy >= minShiftAccuracy &&
    dropped >= minMismatchDrop &&
    chosen.counts.total - chosen.counts.correct <= (zero.counts.total - zero.counts.correct) * 0.6;
  return { zero, chosen: shifted ? chosen : zero, shifted };
}

export function diagnoseReading(input: {
  name: string;
  found: boolean;
  detectedSize: BoardSize | null;
  expectedSize: BoardSize;
  actual: readonly (readonly Stone[])[] | null;
  expected: readonly (readonly Stone[])[];
  cnnActual?: readonly (readonly Stone[])[] | null;
}): FixtureDiagnosis {
  const sizeMatched =
    input.found &&
    input.detectedSize === input.expectedSize &&
    sameShape(input.actual, input.expected);
  if (!sizeMatched || !input.actual) {
    return {
      name: input.name,
      found: input.found,
      expectedSize: input.expectedSize,
      detectedSize: input.detectedSize,
      sizeMatched: false,
      grid: input.found ? 'size-mismatch' : 'not-found',
      shiftX: 0,
      shiftY: 0,
      accuracy: null,
      residualAccuracy: null,
      counts: null,
      cnnResidualAccuracy: null,
      cnnCounts: null
    };
  }

  const alignment = bestShift(input.actual, input.expected);
  const cnn =
    input.cnnActual && sameShape(input.cnnActual, input.expected)
      ? scoreShift(
          input.cnnActual,
          input.expected,
          alignment.chosen.shiftX,
          alignment.chosen.shiftY
        )
      : null;
  return {
    name: input.name,
    found: input.found,
    expectedSize: input.expectedSize,
    detectedSize: input.detectedSize,
    sizeMatched: true,
    grid: alignment.shifted ? 'shifted' : 'aligned',
    shiftX: alignment.chosen.shiftX,
    shiftY: alignment.chosen.shiftY,
    accuracy: alignment.zero.accuracy,
    residualAccuracy: alignment.chosen.accuracy,
    counts: alignment.chosen.counts,
    cnnResidualAccuracy: cnn?.accuracy ?? null,
    cnnCounts: cnn?.counts ?? null
  };
}

export function formatDiagnosis(rows: readonly FixtureDiagnosis[], title?: string): string {
  const header = [
    'fixture'.padEnd(56),
    'found'.padEnd(5),
    'size'.padEnd(5),
    'grid'.padEnd(14),
    'e2e',
    'resid',
    'fp',
    'fn',
    'swap',
    'cnn',
    'cnn_fn',
    'cnn_sw'
  ].join('  ');
  const lines = rows.map((row) => {
    const counts = row.counts;
    const cnn = row.cnnCounts;
    return [
      row.name.padEnd(56),
      (row.found ? 'yes' : 'no').padEnd(5),
      sizeLabel(row),
      gridLabel(row).padEnd(14),
      percent(row.accuracy),
      percent(row.residualAccuracy),
      String(counts?.falsePositive ?? 0).padStart(3),
      String(counts?.falseNegative ?? 0).padStart(3),
      String(counts?.swap ?? 0).padStart(4),
      percent(row.cnnResidualAccuracy),
      String(cnn?.falseNegative ?? 0).padStart(6),
      String(cnn?.swap ?? 0).padStart(6)
    ].join('  ');
  });
  const report = [header, ...lines, summary(rows)].join('\n');
  return title ? `${title}\n${report}` : report;
}

function betterShift(score: ShiftScore, chosen: ShiftScore, zero: ShiftScore): boolean {
  if (zero.counts.total === 0 || score.overlap < zero.counts.total * minShiftCoverage) return false;
  const mismatches = score.counts.total - score.counts.correct;
  const chosenMismatches = chosen.counts.total - chosen.counts.correct;
  if (mismatches !== chosenMismatches) return mismatches < chosenMismatches;
  const magnitude = Math.abs(score.shiftX) + Math.abs(score.shiftY);
  const chosenMagnitude = Math.abs(chosen.shiftX) + Math.abs(chosen.shiftY);
  return magnitude < chosenMagnitude;
}

function sameShape(
  actual: readonly (readonly Stone[])[] | null,
  expected: readonly (readonly Stone[])[]
): actual is readonly (readonly Stone[])[] {
  return (
    actual !== null &&
    actual.length === expected.length &&
    actual.every((row, index) => row.length === expected[index].length)
  );
}

function at(grid: readonly (readonly Stone[])[], x: number, y: number): Stone | undefined {
  if (y < 0 || x < 0 || y >= grid.length || x >= grid[y].length) return undefined;
  return grid[y][x];
}

function sizeLabel(row: FixtureDiagnosis): string {
  const detected = row.detectedSize === null ? '—' : String(row.detectedSize);
  return `${detected}/${row.expectedSize}`.padEnd(5);
}

function gridLabel(row: FixtureDiagnosis): string {
  if (row.grid === 'shifted') {
    const x = row.shiftX > 0 ? `+${row.shiftX}` : String(row.shiftX);
    const y = row.shiftY > 0 ? `+${row.shiftY}` : String(row.shiftY);
    return `shift ${x},${y}`;
  }
  if (row.grid === 'aligned') return 'aligned';
  if (row.grid === 'not-found') return 'not-found';
  return 'size';
}

function percent(value: number | null): string {
  if (value === null) return '   —';
  return `${Math.round(value * 100)}%`.padStart(4);
}

function summary(rows: readonly FixtureDiagnosis[]): string {
  const found = rows.filter((row) => row.found).length;
  const sized = rows.filter((row) => row.sizeMatched).length;
  const shifted = rows.filter((row) => row.grid === 'shifted').length;
  const aligned = rows.filter((row) => row.grid === 'aligned').length;
  const scored = rows.filter((row) => row.accuracy !== null && row.residualAccuracy !== null);
  const endToEnd = mean(scored.map((row) => row.accuracy ?? 0));
  const residual = mean(scored.map((row) => row.residualAccuracy ?? 0));
  const cnnScored = rows.filter((row) => row.cnnResidualAccuracy !== null);
  const cnnResidual = mean(cnnScored.map((row) => row.cnnResidualAccuracy ?? 0));
  const totals = scored.reduce(
    (sum, row) => {
      sum.falsePositive += row.counts?.falsePositive ?? 0;
      sum.falseNegative += row.counts?.falseNegative ?? 0;
      sum.swap += row.counts?.swap ?? 0;
      return sum;
    },
    { falsePositive: 0, falseNegative: 0, swap: 0 }
  );
  const cnnTotals = cnnScored.reduce(
    (sum, row) => {
      sum.falseNegative += row.cnnCounts?.falseNegative ?? 0;
      sum.swap += row.cnnCounts?.swap ?? 0;
      return sum;
    },
    { falseNegative: 0, swap: 0 }
  );
  return [
    '',
    `found ${found}/${rows.length}`,
    `size ${sized}/${rows.length}`,
    `aligned ${aligned}`,
    `shifted ${shifted}`,
    `mean end-to-end ${Math.round(endToEnd * 100)}% (n=${scored.length})`,
    `mean residual ${Math.round(residual * 100)}% (n=${scored.length})`,
    `false positives ${totals.falsePositive}`,
    `false negatives ${totals.falseNegative}`,
    `swaps ${totals.swap}`,
    `mean cnn residual ${Math.round(cnnResidual * 100)}% (n=${cnnScored.length})`,
    `cnn false negatives ${cnnTotals.falseNegative}`,
    `cnn swaps ${cnnTotals.swap}`
  ].join('\n');
}

function mean(values: number[]): number {
  if (values.length === 0) return 0;
  return values.reduce((total, value) => total + value, 0) / values.length;
}
