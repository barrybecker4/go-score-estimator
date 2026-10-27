import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import { createBoard } from '#lib/go/board';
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
  render(BoardEditor, { board: createBoard(9) });

  const point = screen.getByRole('button', { name: 'Row 1, column 1: empty' });
  await fireEvent.click(point);

  expect(screen.getByRole('button', { name: 'Row 1, column 1: black' })).toBeInTheDocument();
});

it('cycles a focused point from the keyboard', async () => {
  render(BoardEditor, { board: createBoard(9) });

  const point = screen.getByRole('button', { name: 'Row 1, column 1: empty' });
  point.focus();
  await fireEvent.keyDown(point, { key: 'Enter' });

  expect(screen.getByRole('button', { name: 'Row 1, column 1: black' })).toBeInTheDocument();
});
