import { describe, expect, it } from 'vitest';
import { mapFromSquare, mapToSquare } from './homography';
import type { ImagePoint, Quadrilateral } from './quad';

const perspective: Quadrilateral = [
  { x: 30, y: 20 },
  { x: 210, y: 40 },
  { x: 180, y: 200 },
  { x: 20, y: 170 }
];

function expectPoint(actual: ImagePoint, expected: ImagePoint) {
  expect(actual.x).toBeCloseTo(expected.x, 4);
  expect(actual.y).toBeCloseTo(expected.y, 4);
}

describe('board homography', () => {
  it('sends each corner of a perspective outline to a corner of the square', () => {
    const side = 200;
    const destinations = [
      { x: 0, y: 0 },
      { x: side, y: 0 },
      { x: side, y: side },
      { x: 0, y: side }
    ];

    perspective.forEach((corner, index) => {
      expectPoint(mapToSquare(perspective, side, corner), destinations[index]);
    });
  });

  it('round-trips a point inside the square and a point outside the photo outline', () => {
    const side = 200;
    for (const point of [
      { x: 50, y: 75 },
      { x: 0, y: 0 },
      { x: 200, y: 200 },
      { x: -20, y: 40 }
    ]) {
      expectPoint(mapFromSquare(perspective, side, mapToSquare(perspective, side, point)), point);
      expectPoint(mapToSquare(perspective, side, mapFromSquare(perspective, side, point)), point);
    }
  });

  it('rejects corners that do not define a board', () => {
    const flat: Quadrilateral = [
      { x: 0, y: 5 },
      { x: 10, y: 5 },
      { x: 20, y: 5 },
      { x: 30, y: 5 }
    ];
    const stacked: Quadrilateral = [
      { x: 4, y: 4 },
      { x: 4, y: 4 },
      { x: 4, y: 4 },
      { x: 4, y: 4 }
    ];

    expect(() => mapToSquare(flat, 100, { x: 10, y: 5 })).toThrow(/usable board outline/);
    expect(() => mapFromSquare(stacked, 100, { x: 0, y: 0 })).toThrow(/usable board outline/);
    expect(() => mapToSquare(perspective, 0, { x: 40, y: 40 })).toThrow(/usable board outline/);
  });
});
