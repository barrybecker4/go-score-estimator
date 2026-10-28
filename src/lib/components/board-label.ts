import type { GroupMark, Stone } from '#lib/go/types';

export function intersectionLabel(
  x: number,
  y: number,
  stone: Stone,
  options: {
    review?: boolean;
    status?: GroupMark;
  }
): string {
  const review = options.review ? ', needs review' : '';
  const decision =
    options.status === 'alive'
      ? ', alive'
      : options.status === 'dead'
        ? ', dead'
        : options.status === 'unsure-alive'
          ? ', unsure, counted as alive'
          : options.status === 'unsure-dead'
            ? ', unsure, counted as dead'
            : options.status === 'ambiguous'
              ? ', unsure'
              : '';
  return `Row ${y + 1}, column ${x + 1}: ${stone ?? 'empty'}${review}${decision}`;
}
