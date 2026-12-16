import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { defineConfig } from '@playwright/test';
import { workspaceEnv } from './e2e/fixtures/workspace';

const baseURL = 'http://127.0.0.1:4173';
const buildDir = 'node_modules/.cache/viva-e2e';

export default defineConfig({
  testDir: './e2e',
  outputDir: join(tmpdir(), 'viva-e2e-results'),
  timeout: 30_000,
  expect: { timeout: 8_000 },
  use: {
    baseURL,
    browserName: 'chromium',
    locale: 'en-US',
    timezoneId: 'Asia/Karachi',
    reducedMotion: 'reduce',
    launchOptions: {
      executablePath: '/usr/bin/google-chrome',
      args: ['--no-sandbox', '--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream'],
    },
    screenshot: 'only-on-failure',
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `vite build --outDir ${buildDir} --emptyOutDir && vite preview --outDir ${buildDir} --host 127.0.0.1 --port 4173 --strictPort`,
    env: workspaceEnv,
    url: baseURL,
    reuseExistingServer: false,
    timeout: 60_000,
  },
  reporter: 'list',
});
