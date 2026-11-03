import type { GroupMark, Stone } from '#lib/go/types';

export function confidenceLabel(confidence: number, review = false): string {
  const percent = Math.round(confidence * 100);
  return review ? `${percent}% confident, marked for review` : `${percent}% confident`;
}

export function intersectionLabel(
  x: number,
  y: number,
  stone: Stone,
  options: {
    review?: boolean;
    status?: GroupMark;
    confidence?: number;
    territory?: 'black' | 'white';
  }
): string {
  const confidence =
    options.confidence === undefined ? '' : `, ${Math.round(options.confidence * 100)}% confident`;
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
  const territory = options.territory ? `, ${options.territory} territory` : '';
  return `Row ${y + 1}, column ${x + 1}: ${stone ?? 'empty'}${confidence}${review}${decision}${territory}`;
}
