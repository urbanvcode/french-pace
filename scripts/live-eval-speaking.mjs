// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk 6.5: the live run of the speaking recipe. Same isolation as scripts/live-eval.mjs
// (throwaway database, no learner data), kept apart so the shared launcher is untouched.
// Spends Luna calls: needs FRENCHPREP_LIVE_EVAL=1, or --dry-run to list the cells.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const args = process.argv.slice(2).filter(x => x !== '--');
const dryRun = args.includes('--dry-run');
if (!dryRun && process.env.FRENCHPREP_LIVE_EVAL !== '1') {
  console.error('The live eval spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it, or pass --dry-run to list its cells.');
  process.exit(2);
}
const root = fs.realpathSync(fs.mkdtempSync(path.join(os.tmpdir(), 'frenchprep-live-eval-')));
const worktrees = spawnSync('git', ['worktree', 'list', '--porcelain'], { encoding: 'utf8' }).stdout || '';
const protectedDatabases = worktrees.split('\n').filter(x => x.startsWith('worktree ')).map(x => path.join(x.slice(9).trim(), 'prisma/dev.db'));
fs.writeFileSync(path.join(root, '.frenchprep-test.json'), JSON.stringify({ format: 'frenchprep-isolated-tests-v1', protectedDatabases }));
const diff = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
if (diff.status !== 0) throw new Error(diff.stderr || 'Could not prepare the eval database.');
const database = path.join(root, 'eval.sqlite');
const db = new DatabaseSync(database);
db.exec(diff.stdout);
db.close();
const { FRENCHPREP_BLOCK_AI: _blocked, ...base } = process.env;
const env = {
  ...base,
  NODE_ENV: 'test',
  FRENCHPREP_TEST_MODE: '1',
  FRENCHPREP_TEST_ROOT: root,
  FRENCHPREP_TEST_DATABASE_URL: `file:${database.replaceAll('\\', '/')}`,
  FRENCHPREP_EVAL_REPORT_DIR: path.resolve('data/eval-reports'),
};
const child = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/live-eval-speaking.mts', ...args], { env, stdio: 'inherit' });
process.exitCode = child.status ?? 1;
