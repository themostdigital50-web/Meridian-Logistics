import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, rmSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const e2eDir = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(e2eDir, '..');
const serverRoot = path.join(root, 'server');
const dbPath = path.join(serverRoot, 'prisma', 'e2e.db');
const databaseUrl = `file:${dbPath.replace(/\\/g, '/')}`;
const prismaCli = path.join(serverRoot, 'node_modules', 'prisma', 'build', 'index.js');

mkdirSync(path.dirname(dbPath), { recursive: true });
for (const suffix of ['', '-journal', '-wal', '-shm']) {
  if (existsSync(`${dbPath}${suffix}`)) rmSync(`${dbPath}${suffix}`);
}

const env = { ...process.env, DATABASE_URL: databaseUrl, JWT_SECRET: 'e2e-test-secret' };

execFileSync(
  process.execPath,
  [prismaCli, 'db', 'push', '--schema', path.join(serverRoot, 'prisma', 'schema.prisma'), '--skip-generate'],
  { cwd: serverRoot, env, stdio: 'inherit' },
);

execFileSync(process.execPath, [path.join(serverRoot, 'dist', 'prisma', 'seed.js')], {
  cwd: serverRoot,
  env,
  stdio: 'inherit',
});
