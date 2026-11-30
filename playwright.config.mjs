/* ─────────── playwright.config.mjs ───────────
   Tests de bout en bout (navigateur réel, écran de téléphone 390 px).
   Séparés de vitest : dossier tests-e2e/, lancés par  npm run test:e2e.

   - Serveur : `npm run dev` en local (réutilise un serveur déjà lancé sur le port 3000).
   - Base de données : celle de .env.local (pré-production). Toute donnée créée commence par « E2E ».
   - Comptes de test : E2E_ADMIN_USER / E2E_ADMIN_PASSWORD, E2E_COMORES_*, E2E_ETRANGER_* lus
     dans .env.local, jamais écrits dans le code.
   - Navigateur : le Chrome installé sur la machine (rien à télécharger). */

import { defineConfig } from '@playwright/test'

try { process.loadEnvFile('.env.local') } catch { /* variables déjà définies (CI) */ }

const PORT = 3000

export default defineConfig({
  testDir: './tests-e2e',
  timeout: 90_000,
  expect: { timeout: 15_000 },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: process.env.E2E_NAVIGATEUR || 'chrome',
    viewport: { width: 390, height: 844 },
    locale: 'fr-FR',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: {
    command: 'npm run dev',
    url: `http://localhost:${PORT}`,
    reuseExistingServer: true,
    timeout: 120_000,
  },
})
