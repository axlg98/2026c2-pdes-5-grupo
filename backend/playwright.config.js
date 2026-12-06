import { defineConfig } from '@playwright/test';
import { existsSync } from 'node:fs';
import { loadEnvFile } from 'node:process';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const repositoryEnv = resolve(dirname(fileURLToPath(import.meta.url)), '..', '.env');
if (existsSync(repositoryEnv)) {
  loadEnvFile(repositoryEnv);
}

export default defineConfig({
  testDir: './test/e2e',
  use: {
    baseURL: process.env.E2E_BASE_URL || 'http://localhost:3000'
  }
});
