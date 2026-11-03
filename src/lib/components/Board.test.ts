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
});
