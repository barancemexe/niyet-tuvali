import { defineConfig } from '@playwright/test';
export default defineConfig({
  testDir: 'tests', testMatch: '*.spec.mjs', fullyParallel: true, timeout: 30_000, workers: 2,
  use: { baseURL: 'http://127.0.0.1:5199', contextOptions: { reducedMotion: 'reduce' }, channel: 'chrome', locale: 'tr-TR', timezoneId: 'Europe/Istanbul', viewport: { width: 1280, height: 800 } },
  webServer: { command: 'node scripts/sunucu.mjs', url: 'http://127.0.0.1:5199', env: { PORT: '5199', GEMINI_API_KEY: '', OPENROUTER_API_KEY: '' }, reuseExistingServer: false },
});
