// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import net from 'node:net';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const browser = process.argv[2] === 'browser';
const args = process.argv.slice(3).filter(x => x !== '--');
// Throwaway databases go on the project's own drive, as the app's database does, not in the
// system temp folder: the system drive here stalls SQLite writes for seconds, and the runner's
// tests time real writes (private/docs/overhaul/PROGRESS.md, "Unreliable tests"). Outside the checkout,
// in fp-work beside the main checkout, so every worktree of this repository shares one folder.
function testRunsFolder() {
  if (process.env.FRENCHPREP_TEST_TMP) return process.env.FRENCHPREP_TEST_TMP;
  try {
    const gitDir = spawnSync('git', ['rev-parse', '--path-format=absolute', '--git-common-dir'], { encoding: 'utf8' }).stdout.trim();
    const folder = path.join(path.dirname(path.dirname(gitDir)), 'fp-work', 'test-runs');
    fs.mkdirSync(folder, { recursive: true });
    return folder;
  } catch {
    return os.tmpdir();
  }
}
// Real path, so string prefix checks in src/lib/test-guard.ts see one canonical root.
const root = fs.realpathSync(fs.mkdtempSync(path.join(testRunsFolder(), 'frenchprep-isolated-tests-')));
const worktrees = spawnSync('git', ['worktree', 'list', '--porcelain'], { encoding: 'utf8' }).stdout || '';
const protectedDatabases = worktrees.split('\n').filter(x => x.startsWith('worktree ')).map(x => path.join(x.slice(9), 'prisma/dev.db'));
fs.writeFileSync(path.join(root, '.frenchprep-test.json'), JSON.stringify({ format: 'frenchprep-isolated-tests-v1', protectedDatabases }));
const diff = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
if (diff.status !== 0) throw new Error(diff.stderr || 'Could not prepare isolated test schema.');
const template = path.join(root, 'template.sqlite');
const db = new DatabaseSync(template);
db.exec(diff.stdout);
db.close();
const database = path.join(root, 'server.sqlite');
fs.copyFileSync(template, database);
if (browser) {
  // Browser specs read real-shaped study content (grammar lessons) instead of live data.
  const seed = JSON.parse(fs.readFileSync('tests/fixtures/browser-seed.json', 'utf8'));
  const server = new DatabaseSync(database, { enableForeignKeyConstraints: false });
  for (const [table, rows] of Object.entries(seed))
    for (const row of rows) {
      const columns = Object.keys(row);
      server.prepare(`INSERT INTO "${table}" (${columns.map(c => `"${c}"`).join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`).run(...Object.values(row));
    }
  server.close();
}
// Tests never see a real paid-voice key, even when the shell has one.
const { ELEVENLABS_API_KEY: _paidKey, ...shellEnv } = process.env;
const env = { ...shellEnv, NODE_ENV: 'test', FRENCHPREP_TEST_MODE: '1', FRENCHPREP_TEST_ROOT: root, FRENCHPREP_TEST_DATABASE_URL: `file:${database.replaceAll('\\', '/')}`, FRENCHPREP_TEST_TEMPLATE_DATABASE: template, FRENCHPREP_BLOCK_AI: '1' };
if (browser) {
  const server = net.createServer();
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const port = server.address().port;
  await new Promise(resolve => server.close(resolve));
  env.FRENCHPREP_TEST_BASE_URL = `http://127.0.0.1:${port}`;
  // Its own build folder, unless the caller names one so two browser runs can go side by side (14.2b).
  env.FRENCHPREP_NEXT_DIST = process.env.FRENCHPREP_E2E_DIST || '.next-e2e';
  // Turbopack only resolves packages inside its root: use the common parent of the
  // project and its (possibly linked) node_modules.
  const deps = fs.realpathSync('node_modules');
  let common = process.cwd();
  while (!deps.startsWith(common + path.sep) && path.dirname(common) !== common) common = path.dirname(common);
  env.FRENCHPREP_TURBOPACK_ROOT = common;
}
console.log(`Isolated test data: ${root}`);
// FRENCHPREP_SKIP_TESTS (comma-separated files) leaves some out of a full run: CI uses it for the AI
// queue's timing tests, which pass on a developer's machine and hang on GitHub's slower runners.
const skipped = new Set((process.env.FRENCHPREP_SKIP_TESTS || '').split(',').map(x => x.trim()).filter(Boolean));
const files = args.length ? args : fs.readdirSync('tests').filter(x => x.endsWith('.test.ts')).map(x => `tests/${x}`).filter(x => !skipped.has(x));
if (skipped.size && !args.length) console.log(`Skipped here: ${[...skipped].join(', ')}`);
const child = browser
  ? spawnSync(process.execPath, ['node_modules/@playwright/test/cli.js', 'test', ...args], { env, stdio: 'inherit' })
  : spawnSync(process.execPath, ['--import', 'tsx', '--import', './scripts/test-bootstrap.mjs', '--test', '--test-concurrency=4', '--test-timeout=300000', ...files], { env, stdio: 'inherit' });
// Keep failed artifacts for inspection; this never removes a directory.
process.exitCode = child.status ?? 1;
