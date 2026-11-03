import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import CaptureStep from './CaptureStep.svelte';

afterEach(cleanup);

describe('CaptureStep', () => {
  it('disables photo buttons until a size is picked', async () => {
    const onFile = vi.fn();
    render(CaptureStep, {
      props: {
        boardSize: null,
        onSelectSize: vi.fn(),
        onFile,
        onPlaceByHand: vi.fn()
      }
    });
    const take = screen.getByRole('button', { name: 'Take photo' });
    expect(take).toHaveAttribute('aria-disabled', 'true');
    await fireEvent.click(take);
    expect(onFile).not.toHaveBeenCalled();
  });

  it('enables photo buttons when size is set', () => {
    render(CaptureStep, {
      props: {
        boardSize: 19,
        onSelectSize: vi.fn(),
        onFile: vi.fn(),
        onPlaceByHand: vi.fn()
      }
    });
    expect(screen.getByRole('button', { name: 'Take photo' })).not.toHaveAttribute(
      'aria-disabled',
      'true'
    );
  });

  it('calls onPlaceByHand for manual placement', async () => {
    const onPlaceByHand = vi.fn();
    render(CaptureStep, {
      props: {
        boardSize: 13,
        onSelectSize: vi.fn(),
        onFile: vi.fn(),
        onPlaceByHand
      }
    });
    await fireEvent.click(screen.getByRole('button', { name: 'Place stones by hand instead' }));
    expect(onPlaceByHand).toHaveBeenCalledOnce();
  });

  it('shows replace photo when hasPhoto', () => {
    render(CaptureStep, {
      props: {
        boardSize: 19,
        hasPhoto: true,
        previewUrl: 'data:image/jpeg;base64,xx',
        onSelectSize: vi.fn(),
        onFile: vi.fn(),
        onPlaceByHand: vi.fn()
      }
    });
    expect(screen.getByRole('button', { name: 'Replace photo' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Take photo' })).not.toBeInTheDocument();
  });
});
