import { describe, expect, it } from 'vitest';
import {
  clampPoint,
  defaultCorners,
  fittedSize,
  moveCorner,
  orderCorners,
  quadrilateral,
  scoreQuadrilateral,
  selectCorners,
  type QuadCandidate,
  type Quadrilateral
} from './quad';

const squareCorners: Quadrilateral = [
  { x: 0, y: 0 },
  { x: 10, y: 0 },
  { x: 10, y: 10 },
  { x: 0, y: 10 }
];

function scored(overrides: Partial<QuadCandidate> = {}): QuadCandidate {
  return {
    corners: squareCorners,
    area: 500,
    imageArea: 1000,
    convex: true,
    edgeSupport: 0,
    ...overrides
  };
}

describe('orderCorners', () => {
  it('rejects an outline that does not have four corners', () => {
    expect(() => quadrilateral([{ x: 0, y: 0 }])).toThrow(/four corners/);
    expect(() =>
      orderCorners([
        { x: 0, y: 0 },
        { x: 1, y: 0 },
        { x: 0, y: 1 }
      ])
    ).toThrow(/four corners/);
  });

  it('starts a left-leaning board at the top-left corner', () => {
    expect(
      orderCorners([
        { x: 0, y: 40 },
        { x: 100, y: 15 },
        { x: 40, y: 10 },
        { x: 90, y: 100 }
      ])
    ).toEqual([
      { x: 40, y: 10 },
      { x: 100, y: 15 },
      { x: 90, y: 100 },
      { x: 0, y: 40 }
    ]);
  });

  it('keeps the top-left of a rotated square before the turn reaches 45 degrees', () => {
    expect(
      orderCorners([
        { x: 130, y: 164 },
        { x: 36, y: 130 },
        { x: 70, y: 36 },
        { x: 164, y: 70 }
      ])
    ).toEqual([
      { x: 70, y: 36 },
      { x: 164, y: 70 },
      { x: 130, y: 164 },
      { x: 36, y: 130 }
    ]);
  });
});

describe('scoreQuadrilateral', () => {
  it('drops candidates that are not a convex four-sided board', () => {
    expect(scoreQuadrilateral(scored({ convex: false }))).toBe(0);
    expect(scoreQuadrilateral(scored({ corners: squareCorners.slice(0, 3) }))).toBe(0);
    expect(scoreQuadrilateral(scored({ imageArea: 0 }))).toBe(0);
    expect(scoreQuadrilateral(scored({ imageArea: -10 }))).toBe(0);
    expect(
      scoreQuadrilateral(
        scored({
          corners: [
            { x: 0, y: 0 },
            { x: 0, y: 0 },
            { x: 10, y: 0 },
            { x: 0, y: 10 }
          ]
        })
      )
    ).toBe(0);
  });

  it('accepts coverage from 5 percent through 98 percent', () => {
    expect(scoreQuadrilateral(scored({ area: 40, imageArea: 1000 }))).toBe(0);
    expect(scoreQuadrilateral(scored({ area: 50, imageArea: 1000 }))).toBeGreaterThan(0);
    expect(scoreQuadrilateral(scored({ area: 980, imageArea: 1000 }))).toBeGreaterThan(0);
    expect(scoreQuadrilateral(scored({ area: 990, imageArea: 1000 }))).toBe(0);
  });

  it('rejects a board more than four times as long as it is wide', () => {
    const stretched = (width: number): QuadCandidate =>
      scored({
        corners: [
          { x: 0, y: 0 },
          { x: width, y: 0 },
          { x: width, y: 10 },
          { x: 0, y: 10 }
        ],
        area: 200
      });

    expect(scoreQuadrilateral(stretched(40))).toBeGreaterThan(0);
    expect(scoreQuadrilateral(stretched(41))).toBe(0);
  });

  it('clamps edge support to the unit interval', () => {
    const saturated = scoreQuadrilateral(scored({ edgeSupport: 5 }));
    const full = scoreQuadrilateral(scored({ edgeSupport: 1 }));
    const none = scoreQuadrilateral(scored({ edgeSupport: 0 }));

    expect(saturated).toBeCloseTo(full);
    expect(scoreQuadrilateral(scored({ edgeSupport: -3 }))).toBeCloseTo(none);
    expect(full).toBeGreaterThan(none);
  });
});

describe('selectCorners', () => {
  it('picks the higher score when several outlines are usable', () => {
    const chosen = selectCorners(
      [
        scored({ area: 160, edgeSupport: 0 }),
        scored({
          corners: [
            { x: 0, y: 0 },
            { x: 70, y: 0 },
            { x: 70, y: 70 },
            { x: 0, y: 70 }
          ],
          area: 490,
          edgeSupport: 1
        })
      ],
      100,
      100
    );

    expect(chosen.confident).toBe(true);
    expect(chosen.corners[1]).toEqual({ x: 70, y: 0 });
  });

  it('falls back when the only outline is a thin strip', () => {
    const chosen = selectCorners(
      [
        scored({
          corners: [
            { x: 0, y: 0 },
            { x: 50, y: 0 },
            { x: 50, y: 10 },
            { x: 0, y: 10 }
          ],
          area: 200
        })
      ],
      80,
      40
    );

    expect(chosen).toEqual({ corners: defaultCorners(80, 40), confident: false });
  });

  it('orders a skewed winning outline from the top left', () => {
    const corners = [
      { x: 0, y: 40 },
      { x: 100, y: 15 },
      { x: 40, y: 10 },
      { x: 90, y: 100 }
    ];
    const chosen = selectCorners(
      [{ corners, area: 5125, imageArea: 40000, convex: true, edgeSupport: 0.8 }],
      200,
      200
    );

    expect(chosen.confident).toBe(true);
    expect(chosen.corners[0]).toEqual({ x: 40, y: 10 });
    expect(chosen.corners[2]).toEqual({ x: 90, y: 100 });
  });
});

describe('corner editing', () => {
  const outline: Quadrilateral = [
    { x: 10, y: 20 },
    { x: 110, y: 20 },
    { x: 110, y: 70 },
    { x: 10, y: 70 }
  ];

  it('moves one corner without changing the outline it was given', () => {
    const next = moveCorner(outline, 0, { x: 12, y: 22 }, 120, 90);

    expect(next[0]).toEqual({ x: 12, y: 22 });
    expect(next[1]).toEqual(outline[1]);
    expect(outline[0]).toEqual({ x: 10, y: 20 });
  });

  it('returns the same outline when the move would cross an edge', () => {
    expect(moveCorner(outline, 1, { x: 15, y: 80 }, 120, 90)).toBe(outline);
  });

  it('clamps a corner onto the image before accepting the move', () => {
    expect(clampPoint({ x: -1, y: 4 }, 0, 0)).toEqual({ x: 0, y: 0 });
    expect(moveCorner(outline, 1, { x: 200, y: 15 }, 120, 90)[1]).toEqual({ x: 120, y: 15 });
  });
});

describe('fittedSize', () => {
  it('scales the long edge to the requested maximum and keeps a sliver at least one pixel', () => {
    expect(fittedSize(3200, 1000, 800)).toEqual({ width: 800, height: 250 });
    expect(fittedSize(100000, 1)).toEqual({ width: 1600, height: 1 });
    expect(fittedSize(2, 2)).toEqual({ width: 2, height: 2 });
  });

  it('uses a five percent inset on a small frame', () => {
    expect(defaultCorners(10, 10)).toEqual([
      { x: 0.5, y: 0.5 },
      { x: 9.5, y: 0.5 },
      { x: 9.5, y: 9.5 },
      { x: 0.5, y: 9.5 }
    ]);
  });
});
