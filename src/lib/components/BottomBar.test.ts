import { cleanup, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BottomBar from './BottomBar.svelte';

afterEach(cleanup);

describe('BottomBar', () => {
  it('marks the primary action busy while reading stones', () => {
    render(BottomBar, {
      props: {
        backLabel: 'Back to Photo',
        onBack: vi.fn(),
        primaryLabel: 'Read stones',
        primaryBusy: true,
        primaryDisabled: true,
        onPrimary: vi.fn()
      }
    });

    const primary = screen.getByRole('button', { name: /Read stones|Reading/i });
    expect(primary).toHaveAttribute('aria-busy', 'true');
    expect(primary).toBeDisabled();
  });
});
