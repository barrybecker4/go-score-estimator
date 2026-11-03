import { cleanup, fireEvent, render } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Board from './Board.svelte';
import type { BoardGroup } from './board-groups';

afterEach(cleanup);

const stones = Array.from({ length: 9 }, () => Array<null | 'black' | 'white'>(9).fill(null));
stones[2][2] = 'black';
stones[2][3] = 'black';
stones[3][2] = 'white';
stones[5][5] = 'white';
stones[5][6] = 'white';
stones[6][5] = 'white';

const deadGroup: BoardGroup = {
  id: '5,5',
  points: [
    { x: 5, y: 5 },
    { x: 6, y: 5 },
    { x: 5, y: 6 }
  ],
  status: 'dead',
  unsure: false
};

const unsureGroup: BoardGroup = {
  id: '2,2',
  points: [
    { x: 2, y: 2 },
    { x: 3, y: 2 }
  ],
  status: 'alive',
  unsure: true
};

const focusedGroup: BoardGroup = {
  id: '3,2',
  points: [{ x: 3, y: 2 }],
  status: 'alive',
  unsure: false
};

function svgHtml(container: HTMLElement): string {
  const svg = container.querySelector('svg.board');
  if (!svg) throw new Error('missing board svg');
  return svg.outerHTML;
}

describe('Board', () => {
  it('snapshots stones mode', () => {
    const { container } = render(Board, {
      boardSize: 9,
      stones,
      mode: 'stones',
      size: 1000,
      lowConfidencePoints: [{ x: 2, y: 2 }],
      selectedPoint: { x: 3, y: 2 }
    });
    expect(svgHtml(container)).toMatchSnapshot();
  });

  it('draws unsure-group rings in stones mode but not focused rings or score mode', () => {
    const base = { boardSize: 9 as const, stones, size: 1000, groups: [unsureGroup, focusedGroup] };
    const stonesView = render(Board, { ...base, mode: 'stones', focusedGroupId: '3,2' });
    const unsureRings = [...stonesView.container.querySelectorAll('.ring.unsure-group')];
    expect(unsureRings).toHaveLength(2);
    for (const ring of unsureRings) {
      expect(ring.getAttribute('stroke-width')).toBe('2');
      expect(ring.getAttribute('stroke-dasharray')).toBe('6 4');
    }
    expect(stonesView.container.querySelector('.ring.focused')).toBeNull();
    stonesView.unmount();

    const scoreView = render(Board, { ...base, mode: 'score', focusedGroupId: '3,2' });
    expect(scoreView.container.querySelector('.ring')).toBeNull();
  });

  it('snapshots groups mode', () => {
    const { container } = render(Board, {
      boardSize: 9,
      stones,
      mode: 'groups',
      size: 1000,
      groups: [deadGroup, unsureGroup, focusedGroup],
      focusedGroupId: '3,2'
    });
    expect(svgHtml(container)).toMatchSnapshot();
  });

  it('snapshots score mode', () => {
    const { container } = render(Board, {
      boardSize: 9,
      stones,
      mode: 'score',
      size: 1000,
      groups: [deadGroup],
      territory: {
        black: [
          { x: 0, y: 0 },
          { x: 1, y: 0 }
        ],
        white: [{ x: 8, y: 8 }]
      }
    });
    expect(svgHtml(container)).toMatchSnapshot();
  });

  it('fires point and group taps', async () => {
    const onPointTap = vi.fn();
    const onGroupTap = vi.fn();
    const { container } = render(Board, {
      boardSize: 9,
      stones,
      mode: 'groups',
      size: 1000,
      groups: [unsureGroup],
      onPointTap,
      onGroupTap
    });
    const hit = container.querySelector('[data-hit="2,2"]');
    if (!hit) throw new Error('missing hit target');
    await fireEvent.click(hit);
    expect(onPointTap).toHaveBeenCalledWith(2, 2);
    expect(onGroupTap).toHaveBeenCalledWith('2,2');
  });

  it('sizes the overlay photo to vision cell centers on the grid', () => {
    const { container } = render(Board, {
      boardSize: 9,
      stones,
      mode: 'stones',
      size: 1000,
      photoUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
      photoOpacity: 0.5
    });
    const photo = container.querySelector('image.board-photo');
    if (!photo) throw new Error('missing board photo');
    // m=50, d=112.5 → x = 50 - 56.25 = -6.25, width = 1012.5
    expect(Number(photo.getAttribute('x'))).toBeCloseTo(-6.25);
    expect(Number(photo.getAttribute('y'))).toBeCloseTo(-6.25);
    expect(Number(photo.getAttribute('width'))).toBeCloseTo(1012.5);
    expect(Number(photo.getAttribute('height'))).toBeCloseTo(1012.5);
  });
});
