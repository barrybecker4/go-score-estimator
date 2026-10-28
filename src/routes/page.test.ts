import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Page from './+page.svelte';

vi.mock('#lib/workers/ownership-client', () => ({
  readOwnership: async (signboard: number[][]) =>
    signboard.map((row) => row.map((value) => (value === 0 ? 0 : -value)))
}));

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

    expect(screen.getByText('White wins by 6.5')).toBeInTheDocument();
    expect(screen.queryByText('The game is a tie')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Japanese territory' })).toBeChecked();
  });

  it('keeps the editor available when the selected file is not an image', async () => {
    render(Page);
    const input = screen.getByLabelText('Board photo');
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });

    await fireEvent.change(input, { target: { files: [file] } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Choose an image file.');
    expect(screen.getByRole('group', { name: '9 by 9 editable board' })).toBeInTheDocument();
  });

  it('marks a whole chain dead and lets one tap flip it', async () => {
    render(Page);

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 2: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Show score' }));
    expect(screen.getByText('Black wins by 72.5')).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));

    expect(
      await screen.findByRole('button', { name: 'Row 1, column 1: black, dead' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Row 1, column 2: black, dead' })
    ).toBeInTheDocument();
    expect(screen.getByText('White wins by 8.5')).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Group review' })).not.toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: black, dead' }));

    expect(
      screen.getByRole('button', { name: 'Row 1, column 1: black, alive' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Row 1, column 2: black, alive' })
    ).toBeInTheDocument();
    expect(screen.getByText('Black wins by 72.5')).toBeInTheDocument();
  });
});
