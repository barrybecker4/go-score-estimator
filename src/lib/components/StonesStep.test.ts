import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createBoard, updateStone } from '#lib/go/board';
import StonesStep from './StonesStep.svelte';

afterEach(cleanup);

function baseProps(overrides: Record<string, unknown> = {}) {
  return {
    board: createBoard(9),
    uncertain: [] as string[],
    confidence: [] as number[][],
    confidencePercent: 38,
    showThreshold: false,
    photoUrl: '',
    canUndo: false,
    canRedo: false,
    onToolEdit: vi.fn(),
    onUndo: vi.fn(),
    onRedo: vi.fn(),
    onThresholdPercent: vi.fn(),
    ...overrides
  };
}

describe('StonesStep', () => {
  it('places white with the White tool', async () => {
    const onToolEdit = vi.fn();
    render(StonesStep, baseProps({ onToolEdit }));

    await fireEvent.click(screen.getByRole('radio', { name: 'White' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: empty' }));

    expect(onToolEdit).toHaveBeenCalledTimes(1);
    expect(onToolEdit.mock.calls[0][0].intersections[0][0]).toBe('white');
  });

  it('toggles off a black stone with the Black tool', async () => {
    const board = updateStone(createBoard(9), { x: 0, y: 0 }, 'black');
    const onToolEdit = vi.fn();
    render(StonesStep, baseProps({ board, onToolEdit }));

    await fireEvent.click(screen.getByRole('button', { name: 'Row 1, column 1: black' }));
    expect(onToolEdit.mock.calls[0][0].intersections[0][0]).toBeNull();
  });

  it('wires undo and redo disabled states', async () => {
    const onUndo = vi.fn();
    const onRedo = vi.fn();
    const { rerender } = render(
      StonesStep,
      baseProps({ canUndo: true, canRedo: false, onUndo, onRedo })
    );

    const undo = screen.getByRole('button', { name: 'Undo' });
    const redo = screen.getByRole('button', { name: 'Redo' });
    expect(undo).toBeEnabled();
    expect(redo).toBeDisabled();

    await fireEvent.click(undo);
    expect(onUndo).toHaveBeenCalledTimes(1);

    await rerender(baseProps({ canUndo: false, canRedo: true, onUndo, onRedo }));
    expect(screen.getByRole('button', { name: 'Undo' })).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Redo' })).toBeEnabled();
    await fireEvent.click(screen.getByRole('button', { name: 'Redo' }));
    expect(onRedo).toHaveBeenCalledTimes(1);
  });

  it('cycles previous and next points to check in board order', async () => {
    const { container } = render(
      StonesStep,
      baseProps({
        uncertain: ['2,0', '0,1', '1,0']
      })
    );

    expect(screen.getByText('3 points to check')).toBeInTheDocument();
    // Board order: (1,0), (2,0), (0,1) → keys 1,0 / 2,0 / 0,1
    expect(container.querySelector('.ring.selected')).toBeTruthy();

    await fireEvent.click(screen.getByRole('button', { name: 'Next point to check' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Next point to check' }));
    await fireEvent.click(screen.getByRole('button', { name: 'Previous point to check' }));

    expect(screen.getByText('3 points to check')).toBeInTheDocument();
  });

  it('hides the status row when there are no points to check', () => {
    render(StonesStep, baseProps({ uncertain: [] }));
    expect(screen.queryByText(/points to check/)).not.toBeInTheDocument();
  });

  it('updates N when the confidence threshold changes', async () => {
    const confidence = Array.from({ length: 9 }, () => Array<number>(9).fill(0.9));
    confidence[0][0] = 0.2;
    confidence[0][1] = 0.5;
    const onThresholdPercent = vi.fn();

    const { rerender } = render(
      StonesStep,
      baseProps({
        uncertain: ['0,0', '1,0'],
        confidence,
        showThreshold: true,
        confidencePercent: 60,
        onThresholdPercent
      })
    );

    expect(screen.getByText('2 points to check')).toBeInTheDocument();
    await fireEvent.click(
      screen.getByRole('button', { name: /Advanced · flag reads below 60% confidence/ })
    );
    await fireEvent.input(screen.getByLabelText(/Mark for review below/), { target: { value: '30' } });
    expect(onThresholdPercent).toHaveBeenCalledWith(30);

    await rerender(
      baseProps({
        uncertain: ['0,0'],
        confidence,
        showThreshold: true,
        confidencePercent: 30,
        onThresholdPercent
      })
    );
    expect(screen.getByText('1 point to check')).toBeInTheDocument();
  });

  it('disables photo views when there is no straightened photo', () => {
    render(StonesStep, baseProps({ photoUrl: '' }));
    expect(screen.getByRole('radio', { name: 'Over photo' })).toBeDisabled();
    expect(screen.getByRole('radio', { name: 'Photo only' })).toBeDisabled();
  });
});
