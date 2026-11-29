// node_modules may not exist yet, so only Node built-ins are available.
import { execSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import { parseEnv } from 'node:util';

const LINKED_PATHS = ['.env', '.vercel', path.join('.codex', 'credentials')];
const PORT_SLOTS = 500;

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

  // Written once, so reruns keep the ports and any settings added later.
  const envLocal = path.join(worktree, '.env.local');
  if (!fs.lstatSync(envLocal, { throwIfNoEntry: false })) {
    const takenPorts = new Set(
      execSync('git worktree list --porcelain', {
        cwd: worktree,
        encoding: 'utf8',
      })
        .split('\n')
        .filter((line) => line.startsWith('worktree '))
        .map((line) => path.join(line.slice('worktree '.length), '.env.local'))
        .filter((file) => fs.existsSync(file))
        .map((file) => parseEnv(fs.readFileSync(file, 'utf8')).WEB_PORT)
    );
    // Stable per worktree; probing skips ports other worktrees already claimed.
    let slot =
      Number.parseInt(
        createHash('sha256').update(worktree).digest('hex').slice(0, 8),
        16
      ) % PORT_SLOTS;
    while (takenPorts.has(String(4000 + slot * 2))) {
      slot = (slot + 1) % PORT_SLOTS;
    }
    const webPort = 4000 + slot * 2;
    fs.writeFileSync(
      envLocal,
      [
        `WEB_PORT=${webPort}`,
        `WXT_PORT=${webPort + 1}`,
        `NEXT_PUBLIC_HOST_NAME="http://localhost:${webPort}"`,
        '',
      ].join('\n'),
      { flag: 'wx' }
    );
  }
}
