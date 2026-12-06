import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config';

// Varsayılan test koşusu emülatör gerektiren kurall testlerini içermez;
// onlar `npm run test:rules` ile vitest.rules.config.ts üzerinden koşar.
const resolvedViteConfig =
  typeof viteConfig === 'function'
    ? (viteConfig as (env: { command: string; mode: string }) => Record<string, unknown>)({
        command: 'serve',
        mode: 'test',
      })
    : viteConfig;

export default mergeConfig(
  resolvedViteConfig as never,
  defineConfig({
    test: {
      environment: 'node',
      exclude: ['**/node_modules/**', '**/dist/**', 'tests/rules/**'],
    },
  })
);
