// node_modules may not exist yet, so only Node built-ins are available.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';

const LINKED_PATHS = ['.env', '.vercel', path.join('.codex', 'credentials')];

const worktree = path.dirname(import.meta.dirname);
const projectRoot = process.env.T3CODE_PROJECT_ROOT;
if (!projectRoot) {
  throw new Error('T3CODE_PROJECT_ROOT is not set. Run this via t3.json.');
}

execSync('pnpm install --frozen-lockfile', { cwd: worktree, stdio: 'inherit' });

if (fs.realpathSync(projectRoot) !== fs.realpathSync(worktree)) {
  // Replace only symlinks so a real file in the worktree always survives.
  for (const file of LINKED_PATHS) {
    const source = path.join(projectRoot, file);
    if (!fs.existsSync(source)) continue;
    const target = path.join(worktree, file);
    const existing = fs.lstatSync(target, { throwIfNoEntry: false });
    if (existing && !existing.isSymbolicLink()) continue;
    if (existing) fs.rmSync(target);
    fs.mkdirSync(path.dirname(target), { recursive: true });
    fs.symlinkSync(source, target);
  }

  // Stable per-worktree ports so parallel dev servers never collide with main's 3000/3001.
  const slot =
    Number.parseInt(
      createHash('sha256').update(worktree).digest('hex').slice(0, 8),
      16
    ) % 500;
  const webPort = 4000 + slot * 2;
  fs.writeFileSync(
    path.join(worktree, '.env.local'),
    [
      `PORT=${webPort}`,
      `WXT_PORT=${webPort + 1}`,
      `NEXT_PUBLIC_HOST_NAME="http://localhost:${webPort}"`,
      '',
    ].join('\n')
  );
}
