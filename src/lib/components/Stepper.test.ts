import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import Stepper from './Stepper.svelte';
import type { StepId } from './steps';

afterEach(cleanup);

const allSteps: StepId[] = ['capture', 'align', 'correct', 'review', 'score'];

function renderStepper(
  overrides: {
    current?: StepId;
    completed?: readonly StepId[];
    onNavigate?: (step: StepId) => void;
  } = {}
) {
  const onNavigate = overrides.onNavigate ?? vi.fn();
  render(Stepper, {
    current: overrides.current ?? 'correct',
    completed: overrides.completed ?? (['capture', 'align'] as const),
    onNavigate
  });
  return { onNavigate };
}

describe('Stepper', () => {
  it('marks the current step with aria-current="step"', () => {
    renderStepper({ current: 'correct', completed: ['capture', 'align'] });

    expect(screen.getByRole('button', { name: /3 Stones/ })).toHaveAttribute(
      'aria-current',
      'step'
    );
    expect(screen.getByRole('navigation', { name: 'Steps' })).toBeInTheDocument();
  });

  it('renders done steps with a check and without a number, and they navigate back', async () => {
    const { onNavigate } = renderStepper({
      current: 'correct',
      completed: ['capture', 'align']
    });

    const photo = screen.getByRole('button', { name: /Photo/ });
    expect(photo).toHaveTextContent('Photo');
    expect(photo).not.toHaveTextContent('1 Photo');
    expect(photo.querySelector('svg, [data-check]')).toBeTruthy();
    expect(photo).not.toHaveAttribute('aria-disabled', 'true');

    await fireEvent.click(photo);
    expect(onNavigate).toHaveBeenCalledWith('capture');
  });

  it('keeps todo steps non-interactive', async () => {
    const { onNavigate } = renderStepper({
      current: 'align',
      completed: ['capture']
    });

    const groups = screen.getByRole('button', { name: /4 Groups/ });
    expect(groups).toHaveAttribute('aria-disabled', 'true');
    await fireEvent.click(groups);
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('does not treat stale later steps as done after inputs become invalid', async () => {
    const { onNavigate } = renderStepper({
      current: 'align',
      completed: ['capture', 'align']
    });

    for (const name of [/3 Stones/, /4 Groups/, /5 Score/]) {
      const button = screen.getByRole('button', { name });
      expect(button).toHaveAttribute('aria-disabled', 'true');
      await fireEvent.click(button);
    }
    expect(onNavigate).not.toHaveBeenCalled();
  });

  it('renders five equal step controls in order', () => {
    renderStepper({ current: 'capture', completed: [] });
    const buttons = screen.getAllByRole('button');
    expect(buttons).toHaveLength(5);
    expect(buttons.map((button) => button.textContent?.replace(/\s+/g, ' ').trim())).toEqual([
      '1 Photo',
      '2 Align',
      '3 Stones',
      '4 Groups',
      '5 Score'
    ]);
    expect(allSteps).toHaveLength(5);
  });
});
