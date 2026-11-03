import { describe, expect, it } from 'vitest';
import { isReadStonesDisabled } from './align-action';

describe('isReadStonesDisabled', () => {
  it('enables Read stones once a photo is ready and reading is idle', () => {
    expect(isReadStonesDisabled({ busy: false, photoReady: true })).toBe(false);
  });

  it('disables Read stones while reading or before a photo is ready', () => {
    expect(isReadStonesDisabled({ busy: true, photoReady: true })).toBe(true);
    expect(isReadStonesDisabled({ busy: false, photoReady: false })).toBe(true);
  });
});
