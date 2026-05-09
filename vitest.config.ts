import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    globals: true,
    root: '.',
    include: ['tests/**/*.test.ts'],
  },
  resolve: {
    alias: {
      '#src': new URL('./src', import.meta.url).pathname,
    },
  },
});
