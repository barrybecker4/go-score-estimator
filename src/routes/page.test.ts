import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { AMBIGUITY_THRESHOLD_KEY } from '#lib/go/ambiguity-threshold';
import { readOwnership } from '#lib/workers/ownership-client';
import Page from './+page.svelte';

vi.mock('#lib/workers/ownership-client', () => ({
  readOwnership: vi.fn(async (signboard: number[][]) =>
    signboard.map((row) => row.map((value) => (value === 0 ? 0 : -value)))
  )
}));

afterEach(() => {
  cleanup();
  window.localStorage.removeItem(AMBIGUITY_THRESHOLD_KEY);
  vi.mocked(readOwnership).mockImplementation(async (signboard: number[][]) =>
    signboard.map((row) => row.map((value) => (value === 0 ? 0 : -value)))
  );
});

async function chooseSize(size: '9×9' | '13×13' | '19×19' = '9×9') {
  await fireEvent.click(screen.getByRole('radio', { name: size }));
}

async function placeStones() {
  await chooseSize();
  await fireEvent.click(screen.getByRole('button', { name: 'Place stones' }));
}

async function openScore() {
  await placeStones();
  await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));
  await fireEvent.click(screen.getByRole('button', { name: 'See score' }));
}

describe('manual position editor', () => {
  it('undo restores the previous matrix', async () => {
    render(Page);
    await placeStones();

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    expect(screen.getByRole('button', { name: 'Row 1, column 1: black' })).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'Row 1, column 1: empty' })).toBeInTheDocument();
  });

  it('creates an empty board when a different size is selected', async () => {
    render(Page);
    await placeStones();

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('radio', { name: '13×13' }));

    expect(screen.getByRole('group', { name: '13 by 13 editable board' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Row 1, column 1: empty' })).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: 'Row 1, column 1: black' })
    ).not.toBeInTheDocument();
  });

  it('shows the Japanese score for an empty board', async () => {
    render(Page);
    await openScore();

    expect(screen.getByText(/White wins by 6\.5/)).toBeInTheDocument();
    expect(screen.getByText('Estimate')).toBeInTheDocument();
    expect(screen.queryByText('The game is a tie')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Japanese territory' })).toBeChecked();
    expect(screen.getByLabelText('Captured black stones')).toBeInTheDocument();
    expect(screen.getByText('Dead stones').parentElement).toHaveTextContent('0 black, 0 white');
  });

  it('paints territory ownership on the score board', async () => {
    render(Page);
    await placeStones();

    const surround = [
      [0, 0],
      [1, 0],
      [2, 0],
      [0, 1],
      [2, 1],
      [0, 2],
      [1, 2],
      [2, 2]
    ] as const;
    for (const [x, y] of surround) {
      await fireEvent.click(
        screen.getByRole('button', { name: `Row ${y + 1}, column ${x + 1}: empty` })
      );
    }

    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));
    for (const [x, y] of surround) {
      const label = `Row ${y + 1}, column ${x + 1}: black`;
      const button = screen
        .getAllByRole('button')
        .find((node) => node.getAttribute('aria-label')?.startsWith(label));
      expect(button).toBeTruthy();
      if (button?.getAttribute('aria-label')?.includes('dead')) {
        await fireEvent.click(button);
      }
    }

    await fireEvent.click(screen.getByRole('button', { name: 'See score' }));
    expect(
      screen.getByRole('button', { name: 'Row 2, column 2: empty, black territory' })
    ).toBeInTheDocument();
    expect(screen.getByText('Territory').parentElement).toHaveTextContent(/black/);
  });

  it('recalculates when the rules or komi change', async () => {
    render(Page);
    await openScore();

    await fireEvent.click(screen.getByRole('radio', { name: 'Chinese area' }));
    expect(screen.queryByLabelText('Captured black stones')).not.toBeInTheDocument();
    expect(screen.getByText('Area')).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('radio', { name: 'Japanese territory' }));
    await fireEvent.input(screen.getByLabelText('Komi'), { target: { value: '0.5' } });
    expect(screen.getByText(/White wins by 0\.5/)).toBeInTheDocument();

    await fireEvent.input(screen.getByLabelText('Captured white stones'), {
      target: { value: '3' }
    });
    expect(screen.getByText(/Black wins by 2\.5/)).toBeInTheDocument();
  });

  it('requires a board size before the photo input is available', async () => {
    render(Page);
    const input = screen.getByLabelText('Board photo');
    expect(input).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Place stones' })).toBeDisabled();
    expect(screen.getByText(/Choose a board size first/)).toBeInTheDocument();

    await chooseSize();
    expect(input).toBeEnabled();
    expect(screen.getByRole('button', { name: 'Place stones' })).toBeEnabled();
  });

  it('keeps the editor available when the selected file is not an image', async () => {
    render(Page);
    await chooseSize();
    const input = screen.getByLabelText('Board photo');
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });

    await fireEvent.change(input, { target: { files: [file] } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Choose an image file.');
    await fireEvent.click(screen.getByRole('button', { name: 'Place stones' }));
    expect(screen.getByRole('group', { name: '9 by 9 editable board' })).toBeInTheDocument();
  });

  it('marks a whole chain dead and lets one tap flip it', async () => {
    render(Page);
    await placeStones();

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 2: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));

    expect(
      await screen.findByRole('button', { name: 'Row 1, column 1: black, dead' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Row 1, column 2: black, dead' })
    ).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'Group review' })).not.toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'See score' }));
    expect(screen.getByText(/White wins by 8\.5/)).toBeInTheDocument();
    expect(screen.getByText('Estimate')).toBeInTheDocument();
    expect(screen.getByText('Dead stones').parentElement).toHaveTextContent('2 black, 0 white');

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: black, dead' }));

    expect(
      screen.getByRole('button', { name: 'Row 1, column 1: black, alive' })
    ).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Row 1, column 2: black, alive' })
    ).toBeInTheDocument();
    expect(screen.getByText(/Black wins by 72\.5/)).toBeInTheDocument();
  });

  it('keeps stones and group choices when moving backward', async () => {
    render(Page);
    await placeStones();
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));
    expect(
      await screen.findByRole('button', { name: 'Row 1, column 1: black, dead' })
    ).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'See score' }));
    expect(screen.getByText(/White wins by 7\.5/)).toBeInTheDocument();
    expect(screen.getByText('Estimate')).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(
      screen.getByRole('button', { name: 'Row 1, column 1: black, dead' })
    ).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(
      screen.getByRole('button', { name: 'Row 1, column 1: black, dead' })
    ).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Back' }));
    expect(screen.queryByRole('group', { name: '9 by 9 editable board' })).not.toBeInTheDocument();

    await placeStones();
    expect(
      screen.getByRole('button', { name: 'Row 1, column 1: black, dead' })
    ).toBeInTheDocument();
  });

  it('does not edit stones when an empty point is tapped during group review', async () => {
    render(Page);
    await placeStones();
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));
    expect(
      await screen.findByRole('button', { name: 'Row 1, column 1: black, dead' })
    ).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 2: empty' }));

    expect(screen.getByRole('button', { name: 'Row 1, column 2: empty' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Row 1, column 1: black, dead' })
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Ambiguity/)).toBeInTheDocument();
  });

  it('reclassifies groups when the ambiguity slider moves', async () => {
    vi.mocked(readOwnership).mockImplementation(async (signboard) =>
      signboard.map((row) => row.map((value) => (value === 0 ? 0 : value * 0.5)))
    );

    render(Page);
    await placeStones();
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));

    expect(
      await screen.findByRole('button', { name: 'Row 1, column 1: black, alive' })
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Ambiguity 55%/)).toBeInTheDocument();

    const slider = screen.getByRole('slider', { name: /Ambiguity/ });
    await fireEvent.input(slider, { target: { value: '100' } });

    expect(
      await screen.findByRole('button', {
        name: 'Row 1, column 1: black, unsure, counted as alive'
      })
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Ambiguity 100% · 1 unsure/)).toBeInTheDocument();

    await fireEvent.input(slider, { target: { value: '0' } });
    expect(
      await screen.findByRole('button', { name: 'Row 1, column 1: black, alive' })
    ).toBeInTheDocument();
    expect(screen.getByLabelText(/Ambiguity 0% · accepting best guesses/)).toBeInTheDocument();
  });

  it('asks before clearing a position and resets to Japanese scoring', async () => {
    render(Page);
    await fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    expect(
      screen.queryByText('Clear the photo, stones, and group choices?')
    ).not.toBeInTheDocument();

    await placeStones();
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    expect(screen.getByText('Clear the photo, stones, and group choices?')).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Row 1, column 1: black' })).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Start over' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Clear position' }));
    await openScore();
    expect(screen.getByRole('button', { name: 'Row 1, column 1: empty' })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Japanese territory' })).toBeChecked();
    expect(screen.getByText(/White wins by 6\.5/)).toBeInTheDocument();
  });
});
