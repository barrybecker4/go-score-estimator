import { describe, expect, it } from 'vitest';
import { isDevToolsEnabled, previousStep, stepName } from './steps';

describe('steps helpers', () => {
  it('names and walks steps', () => {
    expect(stepName('capture')).toBe('Photo');
    expect(previousStep('capture')).toBeNull();
    expect(previousStep('correct')).toBe('align');
  });

  it('enables developer tools from ?dev=1', () => {
    expect(isDevToolsEnabled('?dev=1')).toBe(true);
    expect(isDevToolsEnabled('?foo=1')).toBe(import.meta.env.DEV);
  });
});
