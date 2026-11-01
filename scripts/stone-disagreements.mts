/**
 * Thin wrapper so `npm run vision:disagreements` matches the plan path.
 * The work lives in src/lib/vision/stone-disagreements.test.ts (Vitest).
 */
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('..', import.meta.url));
const result = spawnSync(
  'npx',
  [
    'vitest',
    'run',
    'src/lib/vision/stone-disagreements.test.ts',
    '--disableConsoleIntercept'
  ],
  {
    cwd: root,
    stdio: 'inherit',
    env: { ...process.env, VISION_DISAGREE: '1' }
  }
);
process.exit(result.status ?? 1);
