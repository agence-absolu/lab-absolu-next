import { defineConfig } from '@playwright/test';

export default defineConfig({
  testDir: './tests',
  use: { baseURL: 'http://127.0.0.1:4322', viewport: { width: 1440, height: 900 } },
  webServer: {
    // Servi à la racine pour les tests (en ligne, le site est sous /<slug>/).
    command: 'BASE_PATH=/ npm run build && BASE_PATH=/ npm run preview -- --host 127.0.0.1 --port 4322',
    url: 'http://127.0.0.1:4322',
    reuseExistingServer: !process.env.CI,
  },
});
