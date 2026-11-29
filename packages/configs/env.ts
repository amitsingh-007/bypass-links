import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

// Turbopack does not support import.meta.dirname
const rootDir = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '../..'
);

/**
 * Root .env for local runs; Vercel injects env itself, so its builds never read the file.
 * A worktree's .env.local loads first so its ports win, since loadEnvFile never overwrites.
 */
export const loadRootEnv = () => {
  if (process.env.VERCEL) return;
  for (const file of ['.env.local', '.env']) {
    const envPath = path.join(rootDir, file);
    if (fs.existsSync(envPath)) process.loadEnvFile(envPath);
  }
};
