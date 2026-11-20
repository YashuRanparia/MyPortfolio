import { defineConfig } from 'vitest/config';

// tsconfig has jsx:"preserve" (for Next), so tell the test transformer to compile JSX itself.
export default defineConfig({
  oxc: { jsx: { runtime: 'automatic' } },
  test: {
    include: ['tests/**/*.test.{ts,tsx}'],
    setupFiles: ['tests/setup.ts'],
    env: { SESSION_SECRET: 'test-secret-test-secret-test-secret-123' },
    testTimeout: 20000,
    coverage: { provider: 'v8', include: ['src/**/*.{ts,tsx}'], exclude: ['src/**/*.css'], reporter: ['text-summary', 'text'] },
  },
} as never);
