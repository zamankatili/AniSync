import { defineConfig } from 'vitest/config';

// Firestore kuralları testleri: yalnızca `firebase emulators:exec` altında
// (FIRESTORE_EMULATOR_HOST tanımlı) anlamlıdır. Bkz. package.json: test:rules.
export default defineConfig({
  test: {
    environment: 'node',
    include: ['tests/rules/**/*.test.ts'],
    testTimeout: 30000,
    hookTimeout: 60000,
  },
});
