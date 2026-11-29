import path from 'node:path';

import { loadRootEnv } from '@bypass/configs/env';
import babel from '@rolldown/plugin-babel';
import tailwindcss from '@tailwindcss/vite';
import { redact } from '@tanstack/redact/vite';
import react, { reactCompilerPreset } from '@vitejs/plugin-react';
import { defineConfig } from 'wxt';

import { devManifest, prodOAuth2 } from './src/constants/manifest';

loadRootEnv();

const envDir = path.resolve(import.meta.dirname, '../..');

const isCoverageBuild = process.env.COVERAGE === '1';

export default defineConfig({
  srcDir: 'src',
  // Own dir so a coverage build never overwrites the released one
  ...(isCoverageBuild && { outDir: '.output-coverage' }),
  dev: {
    // Strict only in worktrees, where drifting could take another worktree's port.
    server: {
      port: Number(process.env.WXT_PORT ?? 3001),
      strictPort: process.env.WXT_PORT !== undefined,
    },
  },
  webExt: { disabled: true },
  zip: {
    artifactTemplate: 'chrome-bypass-links-{{version}}.zip',
  },
  manifest: ({ mode }) => ({
    ...devManifest,
    ...(mode === 'production' && { oauth2: prodOAuth2 }),
  }),
  vite() {
    return {
      envDir,
      envPrefix: 'NEXT_PUBLIC_',

      plugins: [
        react(),
        babel({
          presets: [reactCompilerPreset()],
        }),
        redact({ preset: 'full' }),
        tailwindcss(),
      ],
      build: {
        target: 'esnext',
        modulePreload: false,
        ...(isCoverageBuild && { sourcemap: true, minify: false }),
      },
      resolve: {
        tsconfigPaths: true,
      },
    };
  },
});
