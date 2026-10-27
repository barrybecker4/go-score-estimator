import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it } from 'vitest';
import Page from './+page.svelte';

afterEach(cleanup);

describe('manual position editor', () => {
  it('undo restores the previous matrix', async () => {
    render(Page);

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    expect(screen.getByRole('button', { name: 'Row 1, column 1: black' })).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'Row 1, column 1: empty' })).toBeInTheDocument();
  });

  it('keeps the matrix when the current size is reselected', async () => {
    render(Page);

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('radio', { name: '9×9' }));

    expect(screen.getByRole('button', { name: 'Row 1, column 1: black' })).toBeInTheDocument();
  });

  it('creates an empty board when a different size is selected', async () => {
    render(Page);

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('radio', { name: '13×13' }));

    expect(screen.getByRole('group', { name: '13 by 13 editable board' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Row 1, column 1: empty' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Row 1, column 1: black' })
    ).not.toBeInTheDocument();
  });
});
