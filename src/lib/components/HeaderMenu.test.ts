import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import HeaderMenu from './HeaderMenu.svelte';

afterEach(cleanup);

describe('HeaderMenu', () => {
  it('opens a menu with Start over and hides Save corners by default', async () => {
    const onStartOver = vi.fn();
    render(HeaderMenu, { onStartOver, onSaveCorners: vi.fn() });

    expect(screen.queryByRole('menuitem', { name: 'Start over' })).not.toBeInTheDocument();
    await fireEvent.click(screen.getByRole('button', { name: 'More options' }));

    expect(screen.getByRole('menuitem', { name: 'Start over' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: 'Save corners' })).not.toBeInTheDocument();

    await fireEvent.click(screen.getByRole('menuitem', { name: 'Start over' }));
    expect(onStartOver).toHaveBeenCalledOnce();
  });

  it('shows Save corners only when enabled', async () => {
    const onSaveCorners = vi.fn();
    render(HeaderMenu, {
      showSaveCorners: true,
      onStartOver: vi.fn(),
      onSaveCorners
    });

    await fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    const item = screen.getByRole('menuitem', { name: 'Save corners' });
    expect(item).toBeInTheDocument();

    await fireEvent.click(item);
    expect(onSaveCorners).toHaveBeenCalledOnce();
  });

  it('disables Save corners until a board image is loaded', async () => {
    const onSaveCorners = vi.fn();
    render(HeaderMenu, {
      showSaveCorners: true,
      saveCornersDisabled: true,
      onStartOver: vi.fn(),
      onSaveCorners
    });

    await fireEvent.click(screen.getByRole('button', { name: 'More options' }));
    const item = screen.getByRole('menuitem', { name: 'Save corners' });
    expect(item).toBeDisabled();

    await fireEvent.click(item);
    expect(onSaveCorners).not.toHaveBeenCalled();
  });
});
