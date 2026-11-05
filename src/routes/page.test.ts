import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { isDevToolsEnabled } from '#lib/components/steps';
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

async function chooseSize(size: RegExp = /9×9/) {
  await fireEvent.click(screen.getByRole('radio', { name: size }));
}

async function placeStones(size: RegExp = /9×9/) {
  await chooseSize(size);
  await fireEvent.click(screen.getByRole('button', { name: 'Place stones by hand instead' }));
}

async function openScore() {
  await placeStones();
  await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));
  await fireEvent.click(screen.getByRole('button', { name: 'See score' }));
}

async function startOver() {
  await fireEvent.click(screen.getByRole('button', { name: 'More options' }));
  await fireEvent.click(screen.getByRole('menuitem', { name: 'Start over' }));
}

async function goBack() {
  await fireEvent.click(screen.getByRole('button', { name: /Back to/ }));
}

describe('manual position editor', () => {
  it('keeps Save corners disabled until a board image is loaded', async () => {
    render(Page);
    await fireEvent.click(screen.getByRole('button', { name: 'More options' }));

    const beforePhoto = screen.queryByRole('menuitem', { name: 'Save corners' });
    if (isDevToolsEnabled()) {
      expect(beforePhoto).toBeDisabled();
    } else {
      expect(beforePhoto).not.toBeInTheDocument();
    }

    await fireEvent.click(screen.getByRole('menuitem', { name: 'Start over' }));
    await placeStones();
    await fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    const afterHandPlace = screen.queryByRole('menuitem', { name: 'Save corners' });
    if (isDevToolsEnabled()) {
      expect(afterHandPlace).toBeDisabled();
    } else {
      expect(afterHandPlace).not.toBeInTheDocument();
    }
  });

  it('undo and redo restore the previous matrix', async () => {
    render(Page);
    await placeStones();

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    expect(screen.getByRole('button', { name: 'Row 1, column 1: black' })).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(screen.getByRole('button', { name: 'Row 1, column 1: empty' })).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(screen.getByRole('button', { name: 'Row 1, column 1: black' })).toBeInTheDocument();
  });

  it('keeps confidence controls inside Advanced and has no separate photo preview', async () => {
    render(Page);
    await placeStones();

    expect(screen.queryByText(/Mark for review below/)).not.toBeInTheDocument();
    expect(screen.queryByRole('img', { name: 'Straightened board' })).not.toBeInTheDocument();
    expect(screen.queryByText(/Compare this straightened board/)).not.toBeInTheDocument();
    expect(screen.getByRole('radiogroup', { name: 'Stone tool' })).toBeInTheDocument();
  });

  it('locks board size after leaving the photo step', async () => {
    render(Page);
    await placeStones();

    expect(screen.getByText('9×9')).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: /Board size/i })).not.toBeInTheDocument();
  });

  it('shows the Japanese score for an empty board', async () => {
    render(Page);
    await openScore();

    expect(screen.getByRole('heading', { name: /White wins by 6\.5/ })).toBeInTheDocument();
    expect(screen.getByText('Estimate')).toBeInTheDocument();
    expect(screen.queryByText('Jigo')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Japanese territory' })).toBeChecked();
    expect(screen.getByLabelText('Increase black captured')).toBeInTheDocument();
    expect(screen.getByText(/Dead stones removed before counting: 0 black, 0 white/)).toBeInTheDocument();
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
    expect(await screen.findByRole('region', { name: 'Group review' })).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('radio', { name: 'All groups' }));
    for (const dead of screen.getAllByRole('radio', { name: 'Dead' })) {
      if (dead.getAttribute('aria-checked') !== 'true') continue;
      const track = dead.closest('[role="radiogroup"]');
      const aliveBtn = track
        ? Array.from(track.querySelectorAll('[role="radio"]')).find(
            (el) => el.textContent?.trim() === 'Alive'
          )
        : null;
      if (aliveBtn) await fireEvent.click(aliveBtn);
    }

    await fireEvent.click(screen.getByRole('button', { name: /See score/ }));
    expect(screen.getByRole('img', { name: /score view/i })).toBeInTheDocument();
    expect(document.querySelector('.territory-black')).toBeTruthy();
    expect(screen.getByText('Territory')).toBeInTheDocument();
  });

  it('recalculates when the rules or komi change', async () => {
    render(Page);
    await openScore();

    await fireEvent.click(screen.getByRole('radio', { name: 'Chinese area' }));
    expect(screen.getByRole('row', { name: /Stones/ })).toBeInTheDocument();
    expect(screen.queryByRole('row', { name: /Prisoners/ })).not.toBeInTheDocument();

    await fireEvent.click(screen.getByRole('radio', { name: 'Japanese territory' }));
    // Komi 6.5 → 0.5 requires twelve −0.5 steps.
    for (let i = 0; i < 12; i += 1) {
      await fireEvent.click(screen.getByRole('button', { name: 'Decrease komi' }));
    }
    expect(screen.getByRole('heading', { name: /White wins by 0\.5/ })).toBeInTheDocument();

    const whiteCaptured = screen.getByRole('textbox', { name: 'White captured' });
    await fireEvent.input(whiteCaptured, { target: { value: '3' } });
    expect(screen.getByRole('heading', { name: /Black wins by 2\.5/ })).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Increase white captured' }));
    expect(screen.getByRole('heading', { name: /Black wins by 3\.5/ })).toBeInTheDocument();
    expect(whiteCaptured).toHaveValue('4');

    await fireEvent.click(screen.getByRole('button', { name: 'Decrease white captured' }));
    expect(screen.getByRole('heading', { name: /Black wins by 2\.5/ })).toBeInTheDocument();
    expect(whiteCaptured).toHaveValue('3');
  });

  it('enables photo buttons with the default board size', () => {
    render(Page);
    expect(screen.getByRole('radio', { name: /19×19/ })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Take photo' })).not.toHaveAttribute(
      'aria-disabled',
      'true'
    );
    expect(screen.getByRole('button', { name: 'Choose from library' })).not.toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('keeps the editor available when the selected file is not an image', async () => {
    render(Page);
    await chooseSize(/9×9/);
    const input = document.querySelector('input[type="file"][capture]') as HTMLInputElement;
    expect(input).toBeTruthy();
    const file = new File(['hello'], 'notes.txt', { type: 'text/plain' });

    await fireEvent.change(input, { target: { files: [file] } });

    expect(await screen.findByRole('alert')).toHaveTextContent('Choose an image file.');
    await fireEvent.click(screen.getByRole('button', { name: 'Place stones by hand instead' }));
    expect(screen.getByRole('group', { name: '9 by 9 editable board' })).toBeInTheDocument();
  });

  it('marks a whole chain dead and lets one tap flip it', async () => {
    render(Page);
    await placeStones();

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 2: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));

    expect(await screen.findByRole('region', { name: 'Group review' })).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('radio', { name: 'All groups' }));
    expect(screen.getByText(/Black · 2 stones/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Dead' })).toBeChecked();
    expect(screen.queryByLabelText(/Ambiguity/)).not.toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: /See score/ }));
    expect(screen.getByRole('heading', { name: /White wins by 8\.5/ })).toBeInTheDocument();
    expect(screen.getByText('Estimate')).toBeInTheDocument();
    expect(
      screen.getByText(/Dead stones removed before counting: 2 black, 0 white/)
    ).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));
    await fireEvent.click(screen.getByRole('radio', { name: 'All groups' }));
    await fireEvent.click(screen.getByRole('radio', { name: 'Alive' }));
    await fireEvent.click(screen.getByRole('button', { name: /See score/ }));
    expect(screen.getByRole('heading', { name: /Black wins by 72\.5/ })).toBeInTheDocument();
  });

  it('keeps stones and group choices when moving backward', async () => {
    render(Page);
    await placeStones();
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));
    expect(await screen.findByRole('region', { name: 'Group review' })).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('radio', { name: 'All groups' }));
    expect(screen.getByRole('radio', { name: 'Dead' })).toBeChecked();

    await fireEvent.click(screen.getByRole('button', { name: /See score/ }));
    expect(screen.getByText(/White wins by 7\.5/)).toBeInTheDocument();
    expect(screen.getByText('Estimate')).toBeInTheDocument();

    await goBack();
    expect(screen.getByRole('region', { name: 'Group review' })).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('radio', { name: 'All groups' }));
    expect(screen.getByRole('radio', { name: 'Dead' })).toBeChecked();

    await goBack();
    expect(
      screen.getByRole('button', { name: /Row 1, column 1: black/ })
    ).toBeInTheDocument();

    await goBack();
    expect(screen.queryByRole('group', { name: '9 by 9 editable board' })).not.toBeInTheDocument();

    await placeStones();
    expect(
      screen.getByRole('button', { name: /Row 1, column 1: black/ })
    ).toBeInTheDocument();
  });

  it('does not edit stones when an empty point is tapped during group review', async () => {
    render(Page);
    await placeStones();
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));
    expect(await screen.findByRole('region', { name: 'Group review' })).toBeInTheDocument();

    const hit = document.querySelector('[data-hit="1,0"]');
    expect(hit).toBeTruthy();
    await fireEvent.click(hit!);

    await fireEvent.click(screen.getByRole('radio', { name: 'All groups' }));
    expect(screen.getByText(/Black · 1 stone/)).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Dead' })).toBeChecked();
    expect(screen.queryByLabelText(/Ambiguity/)).not.toBeInTheDocument();
  });

  it('keeps Unsure/All filter and has no ambiguity slider', async () => {
    vi.mocked(readOwnership).mockImplementation(async (signboard) =>
      signboard.map((row) => row.map((value) => (value === 0 ? 0 : value * 0.5)))
    );

    render(Page);
    await placeStones();
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));

    expect(await screen.findByRole('region', { name: 'Group review' })).toBeInTheDocument();
    expect(screen.queryByRole('slider')).not.toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Unsure' })).toBeChecked();
    // Default strictness treats 0.5 ownership as a sure alive guess → empty Unsure list.
    expect(screen.getByText('0 groups to check')).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('radio', { name: 'All groups' }));
    expect(screen.getByText('1 groups to check')).toBeInTheDocument();
    expect(screen.getByText(/Black · 1 stone/)).toBeInTheDocument();
  });

  it('asks before clearing a position and resets to Japanese scoring', async () => {
    render(Page);
    await startOver();
    expect(
      screen.queryByText('Clear the photo, stones, and group choices?')
    ).not.toBeInTheDocument();

    await placeStones();
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));
    await startOver();
    expect(screen.getByText('Clear the photo, stones, and group choices?')).toBeInTheDocument();

    await fireEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(screen.getByRole('button', { name: 'Row 1, column 1: black' })).toBeInTheDocument();

    await startOver();
    await fireEvent.click(screen.getByRole('button', { name: 'Clear position' }));
    await openScore();
    expect(screen.getByRole('heading', { name: /White wins by 6\.5/ })).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: 'Japanese territory' })).toBeChecked();
    expect(screen.getByRole('img', { name: /score view/i })).toBeInTheDocument();
  });

  it('keeps the last selected size after start over', async () => {
    render(Page);
    await chooseSize(/9×9/);
    await startOver();
    expect(screen.getByRole('radio', { name: /9×9/ })).toBeChecked();
    expect(screen.getByRole('button', { name: 'Take photo' })).not.toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('goes to stones with an empty board via manual placement', async () => {
    render(Page);
    await placeStones(/13×13/);
    expect(screen.getByRole('group', { name: '13 by 13 editable board' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Row 1, column 1: empty' })).toBeInTheDocument();
    expect(screen.queryByRole('radiogroup', { name: /Board size/i })).not.toBeInTheDocument();
  });
});
