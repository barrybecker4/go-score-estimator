import adapter from '@sveltejs/adapter-static';
import { sveltekit } from '@sveltejs/kit/vite';
import { configDefaults, defineConfig } from 'vitest/config';

const photoDiagnosis = 'src/lib/vision/photos-diagnose.test.ts';

export default defineConfig({
  plugins: [sveltekit({ adapter: adapter() })],
  resolve: {
    conditions: ['browser']
  },
  test: {
    environment: 'jsdom',
    include: ['src/**/*.test.ts'],
    exclude:
      process.env.VISION_DIAGNOSE === '1'
        ? configDefaults.exclude
        : [...configDefaults.exclude, photoDiagnosis],
    setupFiles: ['./vitest-setup.ts']
  }
});
