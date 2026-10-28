import type { ImagePoint, Quadrilateral } from './quad';

export function mapToSquare(corners: Quadrilateral, side: number, point: ImagePoint): ImagePoint {
  return applyHomography(squareHomography(corners, side), point);
}

export function mapFromSquare(corners: Quadrilateral, side: number, point: ImagePoint): ImagePoint {
  return applyHomography(invertHomography(squareHomography(corners, side)), point);
}

function applyHomography(homography: number[], point: ImagePoint): ImagePoint {
  const denominator = homography[6] * point.x + homography[7] * point.y + 1;
  if (Math.abs(denominator) < 1e-8) {
    throw new Error('The corners do not form a usable board outline.');
  }

  return {
    x: (homography[0] * point.x + homography[1] * point.y + homography[2]) / denominator,
    y: (homography[3] * point.x + homography[4] * point.y + homography[5]) / denominator
  };
}

function invertHomography(homography: number[]): number[] {
  const [a, b, c, d, e, f, g, h] = homography;
  const cofactor = [
    e - f * h,
    c * h - b,
    b * f - c * e,
    f * g - d,
    a - c * g,
    c * d - a * f,
    d * h - e * g,
    b * g - a * h,
    a * e - b * d
  ];
  const determinant = a * cofactor[0] + b * cofactor[3] + c * cofactor[6];
  if (Math.abs(determinant) < 1e-8) {
    throw new Error('The corners do not form a usable board outline.');
  }
  const inverse = cofactor.map((value) => value / determinant);
  return inverse.slice(0, 8).map((value) => value / inverse[8]);
}

function squareHomography(corners: Quadrilateral, side: number): number[] {
  const destination = [
    { x: 0, y: 0 },
    { x: side, y: 0 },
    { x: side, y: side },
    { x: 0, y: side }
  ];
  const rows = corners.flatMap((source, index) => {
    const target = destination[index];
    return [
      [source.x, source.y, 1, 0, 0, 0, -target.x * source.x, -target.x * source.y, target.x],
      [0, 0, 0, source.x, source.y, 1, -target.y * source.x, -target.y * source.y, target.y]
    ];
  });
  return solve(rows);
}

function solve(rows: number[][]): number[] {
  const matrix = rows.map((row) => row.slice());
  const size = matrix.length;

  for (let column = 0; column < size; column += 1) {
    let pivot = column;
    for (let row = column + 1; row < size; row += 1) {
      if (Math.abs(matrix[row][column]) > Math.abs(matrix[pivot][column])) pivot = row;
    }

    [matrix[column], matrix[pivot]] = [matrix[pivot], matrix[column]];
    const divisor = matrix[column][column];
    if (Math.abs(divisor) < 1e-10) {
      throw new Error('The corners do not form a usable board outline.');
    }

    for (let columnIndex = column; columnIndex <= size; columnIndex += 1) {
      matrix[column][columnIndex] /= divisor;
    }

    for (let row = 0; row < size; row += 1) {
      if (row === column) continue;
      const factor = matrix[row][column];
      for (let columnIndex = column; columnIndex <= size; columnIndex += 1) {
        matrix[row][columnIndex] -= factor * matrix[column][columnIndex];
      }
    }
  }

  return matrix.map((row) => row[size]);
}
