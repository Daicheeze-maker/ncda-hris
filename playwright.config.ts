import { defineConfig } from '@playwright/test';

// End-to-end tests run on the Microsoft Edge already installed on this computer (no browser download).
// They use the dev server, because the ?as=<employee id> sample sign-in only exists in development.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: true,
  workers: 4,
  reporter: [['list'], ['json', { outputFile: 'e2e/results.json' }]],
  use: { baseURL: 'http://localhost:5180', channel: 'msedge', reducedMotion: 'reduce' },
  webServer: { command: 'npm run dev', url: 'http://localhost:5180', reuseExistingServer: true },
});
