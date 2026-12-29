import { defineConfig } from 'tsup';

export default defineConfig({
  entry: { 'playwright-page': 'src/playwright/page-runtime.ts' },
  format: ['iife'],
  globalName: 'FannyPlaywrightPage',
  platform: 'browser',
  target: 'es2020',
  sourcemap: false,
  dts: false,
  clean: false,
  splitting: false,
  minify: false,
  outExtension: () => ({ js: '.global.js' }),
});
