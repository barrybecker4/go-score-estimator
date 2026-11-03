export type StepId = 'capture' | 'align' | 'correct' | 'review' | 'score';

export type StepDefinition = {
  id: StepId;
  number: number;
  name: string;
};

export const STEPS: readonly StepDefinition[] = [
  { id: 'capture', number: 1, name: 'Photo' },
  { id: 'align', number: 2, name: 'Align' },
  { id: 'correct', number: 3, name: 'Stones' },
  { id: 'review', number: 4, name: 'Groups' },
  { id: 'score', number: 5, name: 'Score' }
] as const;

export function stepName(id: StepId): string {
  const step = STEPS.find((entry) => entry.id === id);
  if (!step) throw new Error(`Unknown step: ${id}`);
  return step.name;
}

export function previousStep(id: StepId): StepId | null {
  const index = STEPS.findIndex((entry) => entry.id === id);
  if (index <= 0) return null;
  return STEPS[index - 1]!.id;
}

export function isDevToolsEnabled(search = ''): boolean {
  if (import.meta.env.DEV) return true;
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  return params.get('dev') === '1';
}
