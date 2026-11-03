import { describe, expect, it } from 'vitest';
import { loupeEdge } from './loupe-placement';

describe('loupeEdge', () => {
  const stage = { width: 400, height: 500 };

  it('uses top-center when the handle is far from that spot', () => {
    expect(loupeEdge({ x: 200, y: 400 }, stage)).toBe('top');
  });

  it('moves to bottom-center when the handle is within 140px of the top loupe spot', () => {
    // top spot center ≈ (200, 48) for 96px loupe
    expect(loupeEdge({ x: 200, y: 80 }, stage)).toBe('bottom');
  });
});
