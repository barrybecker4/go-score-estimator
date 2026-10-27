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

  it('shows the score for the edited position', async () => {
    render(Page);

    await fireEvent.click(screen.getByRole('button', { name: 'Show score' }));

    expect(screen.getByText('White wins by 7.5')).toBeInTheDocument();
    expect(screen.queryByText('The game is a tie')).not.toBeInTheDocument();
  });

  it('keeps the editor available when the selected file is not an image', async () => {
    render(Page);
    const input = screen.getByLabelText('Board photo');
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });

    await fireEvent.change(input, { target: { files: [file] } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Choose an image file.');
    expect(screen.getByRole('group', { name: '9 by 9 editable board' })).toBeInTheDocument();
  });
});
