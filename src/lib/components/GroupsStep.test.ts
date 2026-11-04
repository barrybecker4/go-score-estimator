import { cleanup, fireEvent, render, screen, within } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBoard, updateStone } from '#lib/go/board';
import type { Board, GroupMark } from '#lib/go/types';
import GroupsStep from './GroupsStep.svelte';

afterEach(cleanup);

function boardWithGroups(): Board {
  let board = createBoard(9);
  board = updateStone(board, { x: 0, y: 8 }, 'black');
  board = updateStone(board, { x: 1, y: 8 }, 'black');
  board = updateStone(board, { x: 2, y: 8 }, 'black');
  board = updateStone(board, { x: 7, y: 7 }, 'white');
  board = updateStone(board, { x: 8, y: 7 }, 'white');
  board = updateStone(board, { x: 7, y: 8 }, 'white');
  board = updateStone(board, { x: 8, y: 8 }, 'white');
  board = updateStone(board, { x: 4, y: 0 }, 'black');
  return board;
}

const statuses: Record<string, GroupMark> = {
  '0,8': 'unsure-dead',
  '1,8': 'unsure-dead',
  '2,8': 'unsure-dead',
  '7,7': 'alive',
  '8,7': 'alive',
  '7,8': 'alive',
  '8,8': 'alive',
  '4,0': 'dead'
};

function baseProps(overrides: Record<string, unknown> = {}) {
  return {
    board: boardWithGroups(),
    statuses,
    analysisReady: true,
    analysisMessage: 'Group reading finished.',
    onToggleGroup: vi.fn(),
    onBack: vi.fn(),
    onSeeScore: vi.fn(),
    backLabel: 'Back to Stones',
    ...overrides
  };
}

describe('GroupsStep', () => {
  it('shows the one-line hint and no ambiguity slider', () => {
    render(GroupsStep, baseProps());
    expect(
      screen.getByText('Tap a group to flip it between alive and dead.')
    ).toBeInTheDocument();
    expect(screen.queryByLabelText(/Ambiguity/)).not.toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
  });

  it('defaults to Unsure and counts only unsure groups', async () => {
    render(GroupsStep, baseProps());
    expect(screen.getByText('1 groups to check')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Unsure' })).toBeChecked();
    expect(screen.getByText(/Black · 3 stones/)).toBeInTheDocument();
    expect(screen.queryByText(/White · 4 stones/)).not.toBeInTheDocument();

    await fireEvent.click(screen.getByRole('radio', { name: 'All groups' }));
    expect(screen.getByText('3 groups to check')).toBeInTheDocument();
    expect(screen.getByText(/White · 4 stones/)).toBeInTheDocument();
    expect(screen.getByText(/Black · 1 stone$/)).toBeInTheDocument();
  });

  it('flips a group from the Alive/Dead control', async () => {
    const onToggleGroup = vi.fn();
    render(GroupsStep, baseProps({ onToggleGroup }));

    const row = screen.getByText(/Black · 3 stones/).closest('.group-row');
    if (!row) throw new Error('missing group row');
    await fireEvent.click(within(row as HTMLElement).getByRole('radio', { name: 'Alive' }));

    expect(onToggleGroup).toHaveBeenCalledTimes(1);
    expect(onToggleGroup.mock.calls[0][0]).toEqual({ x: 0, y: 8 });
  });

  it('focuses and toggles when a board stone is tapped', async () => {
    const onToggleGroup = vi.fn();
    const { container } = render(GroupsStep, baseProps({ onToggleGroup }));

    const hit = container.querySelector('[data-hit="1,8"]');
    if (!hit) throw new Error('missing hit');
    await fireEvent.click(hit);

    expect(onToggleGroup).toHaveBeenCalledTimes(1);
    const point = onToggleGroup.mock.calls[0][0] as { x: number; y: number };
    expect([
      { x: 0, y: 8 },
      { x: 1, y: 8 },
      { x: 2, y: 8 }
    ]).toContainEqual(point);
    const focused = container.querySelector('.group-row.focused');
    expect(focused).toBeTruthy();
    expect(focused).toHaveTextContent(/Black · 3 stones/);
  });

  it('focuses a group when its row is clicked without flipping', async () => {
    const onToggleGroup = vi.fn();
    const { container } = render(GroupsStep, baseProps({ onToggleGroup }));

    await fireEvent.click(screen.getByRole('radio', { name: 'All groups' }));
    const label = screen.getByText(/White · 4 stones/);
    await fireEvent.click(label);

    expect(onToggleGroup).not.toHaveBeenCalled();
    expect(container.querySelector('.group-row.focused')).toHaveTextContent(/White · 4 stones/);
  });

  it('disables See score until analysis is ready', () => {
    render(GroupsStep, baseProps({ analysisReady: false }));
    expect(screen.getByRole('button', { name: /See score/ })).toBeDisabled();
  });

  it('wires Back and See score', async () => {
    const onBack = vi.fn();
    const onSeeScore = vi.fn();
    render(GroupsStep, baseProps({ onBack, onSeeScore }));

    await fireEvent.click(screen.getByRole('button', { name: 'Back to Stones' }));
    expect(onBack).toHaveBeenCalledTimes(1);

    await fireEvent.click(screen.getByRole('button', { name: /See score/ }));
    expect(onSeeScore).toHaveBeenCalledTimes(1);
  });
});
