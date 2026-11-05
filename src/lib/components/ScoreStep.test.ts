import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBoard, updateStone } from '#lib/go/board';
import type { Board, ScoreResult } from '#lib/go/types';
import ScoreStep from './ScoreStep.svelte';

afterEach(cleanup);

function baseResult(overrides: Partial<ScoreResult> = {}): ScoreResult {
  return {
    black: { stones: 10, territory: 25, prisoners: 25, total: 50 },
    white: { stones: 8, territory: 8, prisoners: 13, komi: 6.5, total: 27.5 },
    blackTerritory: [],
    whiteTerritory: [],
    neutral: Array.from({ length: 21 }, (_, i) => ({ x: i % 19, y: Math.floor(i / 19) })),
    winner: 'black',
    margin: 22.5,
    phase: 'late',
    estimated: false,
    ...overrides
  };
}

function boardWithStone(): Board {
  return updateStone(createBoard(9), { x: 0, y: 0 }, 'black');
}

function baseProps(overrides: Record<string, unknown> = {}) {
  return {
    board: boardWithStone(),
    result: baseResult(),
    statuses: { '0,0': 'dead' as const },
    deadPoints: [{ x: 0, y: 0 }],
    ruleset: 'japanese' as const,
    komi: 6.5,
    capturedBlack: 0,
    capturedWhite: 0,
    onBack: vi.fn(),
    onReviewGroups: vi.fn(),
    backLabel: 'Back to Groups',
    ...overrides
  };
}

describe('ScoreStep', () => {
  it('shows the result headline, rules line, and score bar', () => {
    render(ScoreStep, baseProps());
    expect(screen.getByRole('heading', { name: 'Black wins by 22.5' })).toBeInTheDocument();
    expect(screen.getByText('Japanese territory · komi 6.5')).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /Black 50.*White 27\.5/i })).toBeInTheDocument();
  });

  it('shows Estimate when the result is estimated', () => {
    render(ScoreStep, baseProps({ result: baseResult({ estimated: true }) }));
    expect(screen.getByText('Estimate')).toBeInTheDocument();
  });

  it('shows attention above the threshold and wires Review groups', async () => {
    const onReviewGroups = vi.fn();
    render(ScoreStep, baseProps({ onReviewGroups }));
    expect(screen.getByText(/21 empty points belong to neither side/)).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('button', { name: 'Review groups' }));
    expect(onReviewGroups).toHaveBeenCalledTimes(1);
  });

  it('hides attention at the threshold', () => {
    render(
      ScoreStep,
      baseProps({
        result: baseResult({
          neutral: Array.from({ length: 20 }, (_, i) => ({ x: i % 19, y: 0 }))
        })
      })
    );
    expect(screen.queryByText(/empty points belong to neither side/)).not.toBeInTheDocument();
  });

  it('switches breakdown rows for Chinese area', async () => {
    render(ScoreStep, baseProps());
    expect(screen.getByText('Prisoners')).toBeInTheDocument();
    expect(screen.queryByText('Stones')).not.toBeInTheDocument();

    await fireEvent.click(screen.getByRole('radio', { name: 'Chinese area' }));
    expect(screen.getByText('Stones')).toBeInTheDocument();
    expect(screen.queryByText('Prisoners')).not.toBeInTheDocument();
  });

  it('exposes Save SGF and Back', async () => {
    const onBack = vi.fn();
    render(ScoreStep, baseProps({ onBack }));
    expect(screen.getByRole('button', { name: /Save SGF/i })).toBeInTheDocument();
    await fireEvent.click(screen.getByRole('button', { name: 'Back to Groups' }));
    expect(onBack).toHaveBeenCalledTimes(1);
  });

  it('does not use an editable board group', () => {
    render(ScoreStep, baseProps());
    expect(screen.queryByRole('group', { name: /editable board/i })).not.toBeInTheDocument();
    expect(screen.getByRole('img', { name: /score view/i })).toBeInTheDocument();
  });

  it('exposes a komi dropdown with handicap, even, and AGA options', () => {
    render(ScoreStep, baseProps());
    const komi = screen.getByRole('combobox', { name: 'Komi' });
    expect(komi).toHaveValue('6.5');
    expect(screen.getByRole('option', { name: '0.5 (handicap game)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '6.5 (even game)' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: '7.5 (even AGA game)' })).toBeInTheDocument();
  });

  it('exposes editable Black and White captured fields', () => {
    render(ScoreStep, baseProps());
    expect(screen.getByRole('textbox', { name: 'Black captured' })).toHaveValue('0');
    expect(screen.getByRole('textbox', { name: 'White captured' })).toHaveValue('0');
  });

  it('reverts an invalid captured draft on blur', async () => {
    render(ScoreStep, baseProps({ capturedWhite: 2 }));
    const whiteCaptured = screen.getByRole('textbox', { name: 'White captured' });
    expect(whiteCaptured).toHaveValue('2');
    await fireEvent.input(whiteCaptured, { target: { value: 'nope' } });
    expect(whiteCaptured).toHaveValue('nope');
    await fireEvent.blur(whiteCaptured);
    expect(whiteCaptured).toHaveValue('2');
  });
});
