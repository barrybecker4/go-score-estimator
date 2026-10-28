import { describe, expect, it } from 'vitest';
import { mapFromSquare, mapToSquare } from './geometry/homography';
import {
  clampPoint,
  defaultCorners,
  fittedSize,
  isSelfIntersecting,
  minimumQuadScore,
  moveCorner,
  orderCorners,
  scoreQuadrilateral,
  selectCorners,
  warpSide,
  type Quadrilateral
} from './geometry/quad';

const rectangle: Quadrilateral = [
  { x: 10, y: 20 },
  { x: 110, y: 20 },
  { x: 110, y: 70 },
  { x: 10, y: 70 }
];

describe('board outline geometry', () => {
  it('orders corners from the top left and clamps them to the image', () => {
    expect(orderCorners([rectangle[2], rectangle[0], rectangle[3], rectangle[1]])).toEqual(
      rectangle
    );
    expect(clampPoint({ x: -4, y: 25 }, 100, 80)).toEqual({ x: 0, y: 25 });
    expect(clampPoint({ x: 140, y: 90 }, 100, 80)).toEqual({ x: 100, y: 80 });
    expect(defaultCorners(100, 80)).toEqual([
      { x: 5, y: 4 },
      { x: 95, y: 4 },
      { x: 95, y: 76 },
      { x: 5, y: 76 }
    ]);
  });

  it('orders a diamond without repeating a corner', () => {
    expect(
      orderCorners([
        { x: 50, y: 0 },
        { x: 100, y: 50 },
        { x: 50, y: 100 },
        { x: 0, y: 50 }
      ])
    ).toEqual([
      { x: 50, y: 0 },
      { x: 100, y: 50 },
      { x: 50, y: 100 },
      { x: 0, y: 50 }
    ]);
  });

  it('maps a straightened point back onto the photo', () => {
    const origin = mapFromSquare(rectangle, 100, { x: 0, y: 0 });
    const opposite = mapFromSquare(rectangle, 100, { x: 100, y: 100 });
    const center = mapFromSquare(rectangle, 100, { x: 50, y: 50 });
    expect(origin.x).toBeCloseTo(rectangle[0].x);
    expect(origin.y).toBeCloseTo(rectangle[0].y);
    expect(opposite.x).toBeCloseTo(rectangle[2].x);
    expect(opposite.y).toBeCloseTo(rectangle[2].y);
    expect(center.x).toBeCloseTo(60);
    expect(center.y).toBeCloseTo(45);
  });

  it('rejects a corner move that twists the outline', () => {
    const twisted: Quadrilateral = [
      { x: 0, y: 0 },
      { x: 10, y: 10 },
      { x: 0, y: 10 },
      { x: 10, y: 0 }
    ];

    expect(isSelfIntersecting(rectangle)).toBe(false);
    expect(isSelfIntersecting(twisted)).toBe(true);
    expect(moveCorner(rectangle, 1, { x: 15, y: 80 }, 120, 90)).toEqual(rectangle);
    expect(moveCorner(rectangle, 1, { x: 130, y: 15 }, 120, 90)[1]).toEqual({ x: 120, y: 15 });
  });

  it('maps a rectangle onto the destination square', () => {
    expect(warpSide(9)).toBe(576);
    expect(warpSide(13)).toBe(832);
    expect(warpSide(19)).toBe(1200);
    expect(mapToSquare(rectangle, 100, rectangle[0]).x).toBeCloseTo(0);
    expect(mapToSquare(rectangle, 100, rectangle[0]).y).toBeCloseTo(0);
    expect(mapToSquare(rectangle, 100, rectangle[1]).x).toBeCloseTo(100);
    expect(mapToSquare(rectangle, 100, rectangle[1]).y).toBeCloseTo(0);
    expect(mapToSquare(rectangle, 100, rectangle[2]).x).toBeCloseTo(100);
    expect(mapToSquare(rectangle, 100, rectangle[2]).y).toBeCloseTo(100);
    expect(mapToSquare(rectangle, 100, rectangle[3]).x).toBeCloseTo(0);
    expect(mapToSquare(rectangle, 100, rectangle[3]).y).toBeCloseTo(100);
    expect(mapToSquare(rectangle, 100, { x: 60, y: 45 }).x).toBeCloseTo(50);
    expect(mapToSquare(rectangle, 100, { x: 60, y: 45 }).y).toBeCloseTo(50);
  });

  it('keeps images within 1600 pixels on the longest edge', () => {
    expect(fittedSize(2000, 1000)).toEqual({ width: 1600, height: 800 });
    expect(fittedSize(100, 4000)).toEqual({ width: 40, height: 1600 });
    expect(fittedSize(800, 600)).toEqual({ width: 800, height: 600 });
  });

  it('uses an inset outline when no confident quadrilateral is found', () => {
    const strong = scoreQuadrilateral({
      corners: [
        { x: 10, y: 10 },
        { x: 90, y: 12 },
        { x: 88, y: 90 },
        { x: 12, y: 92 }
      ],
      area: 6400,
      imageArea: 10000,
      convex: true,
      edgeSupport: 0.8
    });
    const chosen = selectCorners(
      [
        {
          corners: [
            { x: 10, y: 10 },
            { x: 90, y: 12 },
            { x: 88, y: 90 },
            { x: 12, y: 92 }
          ],
          area: 6400,
          imageArea: 10000,
          convex: true,
          edgeSupport: 0.8
        }
      ],
      100,
      100
    );

    expect(strong).toBeGreaterThanOrEqual(minimumQuadScore);
    expect(chosen.confident).toBe(true);
    expect(chosen.corners[0]).toEqual({ x: 10, y: 10 });
    expect(selectCorners([], 100, 80)).toEqual({
      corners: defaultCorners(100, 80),
      confident: false
    });
    expect(
      scoreQuadrilateral({
        corners: [
          { x: 0, y: 0 },
          { x: 4, y: 0 },
          { x: 4, y: 4 },
          { x: 0, y: 4 }
        ],
        area: 16,
        imageArea: 10000,
        convex: true,
        edgeSupport: 1
      })
    ).toBe(0);
  });
});
