import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/svelte';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { Quadrilateral } from '#lib/vision/geometry/quad';

const firstCorners: Quadrilateral = [
  { x: 10, y: 10 },
  { x: 90, y: 10 },
  { x: 90, y: 70 },
  { x: 10, y: 70 }
];

const secondCorners: Quadrilateral = [
  { x: 20, y: 15 },
  { x: 80, y: 15 },
  { x: 80, y: 65 },
  { x: 20, y: 65 }
];

const detectBoardCorners = vi.fn();
const alignPhoto = vi.fn();

vi.mock('#lib/vision/image', () => ({
  decodePhoto: vi.fn(async () => ({
    imageData: {
      width: 100,
      height: 80,
      data: new Uint8ClampedArray(100 * 80 * 4)
    },
    previewUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw='
  }))
}));

vi.mock('#lib/vision/opencv', () => ({
  loadOpenCv: vi.fn(async () => ({}))
}));

vi.mock('#lib/vision/board/detect', () => ({
  detectBoardCorners: (...args: unknown[]) => detectBoardCorners(...args)
}));

vi.mock('#lib/vision/board/align', () => ({
  alignPhoto: (...args: unknown[]) => alignPhoto(...args)
}));

vi.mock('#lib/vision/stones/model', () => ({
  loadStoneModel: vi.fn(),
  readBoardWithModel: vi.fn()
}));

vi.mock('#lib/vision/stones/classify', () => ({
  lowConfidenceThreshold: 0.55,
  readBoard: vi.fn()
}));

vi.mock('#lib/vision/warp', () => ({
  warpBoard: vi.fn()
}));

import PhotoCapture from './PhotoCapture.svelte';

afterEach(() => {
  cleanup();
  detectBoardCorners.mockReset();
  alignPhoto.mockReset();
});

beforeEach(() => {
  detectBoardCorners.mockReturnValue({ corners: firstCorners, confident: true });
  alignPhoto.mockImplementation((_image, detected) => ({
    corners: detected.corners,
    found: true
  }));
});

describe('PhotoCapture align view', () => {
  it('shows Auto-detect and resets corners to a new detection', async () => {
    const result = render(PhotoCapture, {
      props: { boardSize: 9, view: 'align' }
    });
    const api = result.component as unknown as { openFile: (file: File) => Promise<void> };
    await api.openFile(new File(['x'], 'board.jpg', { type: 'image/jpeg' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Top left corner' })).toBeInTheDocument();
    });

    expect(screen.getByRole('button', { name: 'Top left corner' }).style.left).toBe('10%');

    detectBoardCorners.mockReturnValue({ corners: secondCorners, confident: true });
    await fireEvent.click(screen.getByRole('button', { name: 'Auto-detect' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Top left corner' }).style.left).toBe('20%');
    });
    expect(screen.queryByText(/Check the outline/i)).not.toBeInTheDocument();
    expect(
      screen.getByText(/Drag each handle onto a corner of the wooden board/i)
    ).toBeInTheDocument();
  });

  it('keeps corners when leaving Align and coming back', async () => {
    const result = render(PhotoCapture, {
      props: { boardSize: 9, view: 'align' }
    });
    const api = result.component as unknown as { openFile: (file: File) => Promise<void> };
    await api.openFile(new File(['x'], 'board.jpg', { type: 'image/jpeg' }));

    await waitFor(() => {
      expect(screen.getByRole('button', { name: 'Top left corner' })).toBeInTheDocument();
    });

    const handle = screen.getByRole('button', { name: 'Top left corner' });
    handle.focus();
    await fireEvent.keyDown(handle, { key: 'ArrowRight' });
    expect(screen.getByRole('button', { name: 'Top left corner' }).style.left).toBe('11%');

    await result.rerender({ boardSize: 9, view: 'closed' });
    expect(screen.queryByRole('button', { name: 'Top left corner' })).not.toBeInTheDocument();

    await result.rerender({ boardSize: 9, view: 'align' });
    expect(screen.getByRole('button', { name: 'Top left corner' }).style.left).toBe('11%');
  });
});
