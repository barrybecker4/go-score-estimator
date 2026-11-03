import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBoard, updateStone } from '#lib/go/board';
import type { BoardSize } from '#lib/go/types';
import BoardEditor from './BoardEditor.svelte';

afterEach(cleanup);

describe.each([
  [9, 9],
  [13, 13],
  [19, 19]
] as [BoardSize, BoardSize][])('BoardEditor %s×%s', (size) => {
  it(`renders ${size} horizontal and ${size} vertical lines`, () => {
    const { container } = render(BoardEditor, { board: createBoard(size) });

    expect(container.querySelectorAll('[data-line="horizontal"]')).toHaveLength(size);
    expect(container.querySelectorAll('[data-line="vertical"]')).toHaveLength(size);
  });
});

it('cycles a point when it is activated', async () => {
  const board = createBoard(9);
  const onchange = vi.fn();
  render(BoardEditor, { board, onchange });

  const point = screen.getByRole('button', { name: 'Row 1, column 1: empty' });
  await fireEvent.click(point);

  expect(onchange).toHaveBeenCalledWith(
    expect.objectContaining({ intersections: expect.arrayContaining([expect.any(Array)]) })
  );
  expect(onchange.mock.calls[0][0].intersections[0][0]).toBe('black');
  expect(board.intersections[0][0]).toBeNull();
});

it('cycles a focused point from the keyboard', async () => {
  const onchange = vi.fn();
  render(BoardEditor, { board: createBoard(9), onchange });

  const point = screen.getByRole('button', { name: 'Row 1, column 1: empty' });
  point.focus();
  await fireEvent.keyDown(point, { key: 'Enter' });

  expect(onchange.mock.calls[0][0].intersections[0][0]).toBe('black');
});

it('exposes exactly one intersection in the tab order', () => {
  render(BoardEditor, { board: createBoard(19) });

  const points = screen.getAllByRole('button');
  expect(points.filter((point) => point.getAttribute('tabindex') === '0')).toHaveLength(1);
  expect(points.filter((point) => point.getAttribute('tabindex') === '-1')).toHaveLength(360);
});

it('moves focus between intersections with arrow keys', async () => {
  render(BoardEditor, { board: createBoard(9) });

  const first = screen.getByRole('button', { name: 'Row 1, column 1: empty' });
  first.focus();

  await fireEvent.keyDown(first, { key: 'ArrowRight' });
  const right = screen.getByRole('button', { name: 'Row 1, column 2: empty' });
  expect(right).toHaveFocus();
  expect(right).toHaveAttribute('tabindex', '0');
  expect(first).toHaveAttribute('tabindex', '-1');

  await fireEvent.keyDown(right, { key: 'ArrowDown' });
  expect(screen.getByRole('button', { name: 'Row 2, column 2: empty' })).toHaveFocus();
});

it('clamps arrow navigation at the board edge', async () => {
  render(BoardEditor, { board: createBoard(9) });

  const first = screen.getByRole('button', { name: 'Row 1, column 1: empty' });
  first.focus();
  await fireEvent.keyDown(first, { key: 'ArrowLeft' });

  expect(first).toHaveFocus();
});

it('marks an uncertain intersection for review', () => {
  const board = updateStone(createBoard(9), { x: 0, y: 0 }, 'black');
  const { container } = render(BoardEditor, { board, uncertain: ['0,0'] });

  expect(
    screen.getByRole('button', { name: 'Row 1, column 1: black, needs review' })
  ).toBeInTheDocument();
  expect(screen.getByRole('button', { name: 'Row 1, column 2: empty' })).toBeInTheDocument();
  expect(container.querySelectorAll('.uncertain')).toHaveLength(1);
});

it('shows recognition confidence on hover and in the accessible name', () => {
  const board = updateStone(
    updateStone(createBoard(9), { x: 0, y: 0 }, 'white'),
    { x: 1, y: 0 },
    'white'
  );
  const confidence = Array.from({ length: 9 }, () => Array<number>(9).fill(0.95));
  confidence[0][0] = 0.95;
  confidence[0][1] = 0.612;
  const { container } = render(BoardEditor, {
    board,
    confidence,
    uncertain: ['1,0']
  });

  expect(
    screen.getByRole('button', { name: 'Row 1, column 1: white, 95% confident' })
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', {
      name: 'Row 1, column 2: white, 61% confident, needs review'
    })
  ).toBeInTheDocument();
  expect(container.querySelector('title')?.textContent).toBe('95% confident');
  expect([...container.querySelectorAll('title')].map((node) => node.textContent)).toEqual(
    expect.arrayContaining(['95% confident', '61% confident, marked for review'])
  );
});

it('toggles a chain from the board without changing the stone', async () => {
  const board = updateStone(
    updateStone(createBoard(9), { x: 0, y: 0 }, 'black'),
    { x: 1, y: 0 },
    'black'
  );
  const onchange = vi.fn();
  const onToggleChain = vi.fn();
  render(BoardEditor, {
    board,
    onchange,
    onToggleChain,
    statuses: { '0,0': 'alive', '1,0': 'alive' }
  });

  await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: black, alive' }));

  expect(onToggleChain).toHaveBeenCalledWith({ x: 0, y: 0 });
  expect(onchange).not.toHaveBeenCalled();
  expect(screen.getByRole('button', { name: 'Row 1, column 2: black, alive' })).toBeInTheDocument();
});

it('ignores empty intersections while group toggle mode is active', async () => {
  const board = updateStone(createBoard(9), { x: 0, y: 0 }, 'black');
  const onchange = vi.fn();
  const onToggleChain = vi.fn();
  render(BoardEditor, {
    board,
    onchange,
    onToggleChain,
    statuses: { '0,0': 'alive' }
  });

  await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 2: empty' }));

  expect(onchange).not.toHaveBeenCalled();
  expect(onToggleChain).not.toHaveBeenCalled();
});

it('marks an unsure group and says how it is counted', () => {
  const board = updateStone(
    updateStone(createBoard(9), { x: 0, y: 0 }, 'black'),
    { x: 1, y: 0 },
    'black'
  );
  const { container } = render(BoardEditor, {
    board,
    statuses: { '0,0': 'unsure-dead', '1,0': 'unsure-dead' }
  });

  expect(
    screen.getByRole('button', { name: 'Row 1, column 1: black, unsure, counted as dead' })
  ).toBeInTheDocument();
  expect(
    screen.getByRole('button', { name: 'Row 1, column 2: black, unsure, counted as dead' })
  ).toBeInTheDocument();
  expect(container.querySelectorAll('.unsure-group')).toHaveLength(2);
});

it('keeps one tab stop when the board becomes smaller', async () => {
  const { rerender } = render(BoardEditor, { board: createBoard(19) });
  screen.getByRole('button', { name: 'Row 19, column 19: empty' }).focus();

  await rerender({ board: createBoard(9) });

  expect(
    screen.getAllByRole('button').filter((point) => point.getAttribute('tabindex') === '0')
  ).toHaveLength(1);
});
