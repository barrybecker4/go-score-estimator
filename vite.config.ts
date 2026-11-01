import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { configDefaults, defineConfig } from 'vitest/config';

const photoDiagnosis = 'src/lib/vision/photos-diagnose.test.ts';
const stoneDisagreements = 'src/lib/vision/stone-disagreements.test.ts';

export default defineConfig({
  plugins: [sveltekit({ adapter: adapter() })],
  resolve: {
    // Prefer ORT's extern-wasm build so runtime loads /models/*.wasm.
    conditions: ['onnxruntime-web-use-extern-wasm', 'browser']
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    exclude: [
      ...configDefaults.exclude,
      ...(process.env.VISION_DIAGNOSE === '1' ? [] : [photoDiagnosis]),
      ...(process.env.VISION_DISAGREE === '1' ? [] : [stoneDisagreements])
    ],
    setupFiles: ['./vitest-setup.ts']
  }
});
