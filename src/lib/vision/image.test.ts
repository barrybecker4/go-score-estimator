import { describe, expect, it } from 'vitest';
import { imageFileError } from './image';

describe('imageFileError', () => {
  it('rejects non-image files', () => {
    expect(imageFileError(new File(['hello'], 'notes.txt', { type: 'text/plain' }))).toBe(
      'Choose an image file.'
    );
  });

  it('accepts image files', () => {
    expect(imageFileError(new File([], 'board.jpg', { type: 'image/jpeg' }))).toBeNull();
  });
});
