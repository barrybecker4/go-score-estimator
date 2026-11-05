export function formatPoints(value: number): string {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

export function outcomeText(winner: 'black' | 'white' | 'tie', margin: number): string {
  if (winner === 'tie') return 'Jigo';
  const name = winner === 'black' ? 'Black' : 'White';
  return `${name} wins by ${formatPoints(margin)}`;
}

export function rulesKomiLine(ruleset: 'japanese' | 'chinese', komi: number): string {
  const rules = ruleset === 'japanese' ? 'Japanese territory' : 'Chinese area';
  return `${rules} · komi ${formatPoints(komi)}`;
}

export function parseDecimal(value: string): number | null {
  if (value.trim() === '') return null;
  const next = Number(value);
  return Number.isFinite(next) ? next : null;
}

export function parseNonNegativeInt(value: string): number | null {
  if (!/^\d+$/.test(value)) return null;
  return Number(value);
}
