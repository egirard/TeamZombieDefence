import { defineConfig } from 'vitest/config';

// The Firestore rules, tested against the emulator: `bun run test:rules`.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.test.ts'],
    fileParallelism: false
  }
});
