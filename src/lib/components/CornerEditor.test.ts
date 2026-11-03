import { cleanup, fireEvent, render, screen } from '@testing-library/svelte';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Quadrilateral } from '#lib/vision/geometry/quad';
import CornerEditor from './CornerEditor.svelte';

afterEach(cleanup);

const corners: Quadrilateral = [
  { x: 10, y: 20 },
  { x: 110, y: 20 },
  { x: 110, y: 90 },
  { x: 10, y: 90 }
];

function renderEditor(onchange = vi.fn(), nextCorners: Quadrilateral = corners) {
  return render(CornerEditor, {
    props: {
      imageUrl: 'data:image/gif;base64,R0lGODlhAQABAAAAACw=',
      width: 120,
      height: 100,
      corners: nextCorners,
      onchange
    }
  });
}

describe('CornerEditor', () => {
  it('nudges a focused handle one pixel with arrow keys', async () => {
    const onchange = vi.fn();
    renderEditor(onchange);

    const handle = screen.getByRole('button', { name: 'Top left corner' });
    handle.focus();
    await fireEvent.keyDown(handle, { key: 'ArrowRight' });

    expect(onchange).toHaveBeenCalledWith([
      { x: 11, y: 20 },
      corners[1],
      corners[2],
      corners[3]
    ]);
  });

  it('nudges ten pixels with Shift+arrow', async () => {
    const onchange = vi.fn();
    renderEditor(onchange);

    const handle = screen.getByRole('button', { name: 'Top right corner' });
    handle.focus();
    await fireEvent.keyDown(handle, { key: 'ArrowDown', shiftKey: true });

    expect(onchange).toHaveBeenCalledWith([
      corners[0],
      { x: 110, y: 30 },
      corners[2],
      corners[3]
    ]);
  });

  it('clamps a handle at the image edge', async () => {
    const onchange = vi.fn();
    const edge: Quadrilateral = [
      { x: 0, y: 0 },
      { x: 120, y: 0 },
      { x: 120, y: 100 },
      { x: 0, y: 100 }
    ];
    renderEditor(onchange, edge);

    const handle = screen.getByRole('button', { name: 'Top left corner' });
    handle.focus();
    await fireEvent.keyDown(handle, { key: 'ArrowLeft' });
    await fireEvent.keyDown(handle, { key: 'ArrowUp' });

    expect(onchange).not.toHaveBeenCalled();
  });

  it('shows a loupe while dragging and hides it afterward', async () => {
    const { container } = renderEditor();
    const handle = screen.getByRole('button', { name: 'Bottom right corner' });

    expect(container.querySelector('.loupe')).toBeNull();

    await fireEvent.pointerDown(handle, { pointerId: 1, clientX: 50, clientY: 50 });
    expect(container.querySelector('.loupe')).not.toBeNull();

    await fireEvent.pointerUp(handle, { pointerId: 1 });
    expect(container.querySelector('.loupe')).toBeNull();
  });
});
