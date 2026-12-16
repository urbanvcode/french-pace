// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk T.3c: the quiz check on seeded and real quizzes, through the gateway. Spends Luna calls, so it
// needs FRENCHPREP_LIVE_EVAL=1. Works on a throwaway copy of a database under fp-work; the source is
// only copied, never written. Replies go to --out, to be read by hand.
//   FRENCHPREP_LIVE_EVAL=1 node scripts/live-eval-tutor-quiz-check.mjs --out <folder> --set tune|holdout|wild [--parallel 3]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const args = process.argv.slice(2).filter(x => x !== '--');
const value = name => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
if (process.env.FRENCHPREP_LIVE_EVAL !== '1') {
  console.error('A live run spends AI quota. Set FRENCHPREP_LIVE_EVAL=1.');
  process.exit(2);
}
const out = value('--out');
if (!out) throw new Error('--out is required.');
fs.mkdirSync(out, { recursive: true });
const root = fs.realpathSync(fs.mkdtempSync(path.join(out, 'run-')));
const worktrees = spawnSync('git', ['worktree', 'list', '--porcelain'], { encoding: 'utf8' }).stdout || '';
const protectedDatabases = worktrees.split('\n').filter(x => x.startsWith('worktree ')).map(x => path.join(x.slice(9).trim(), 'prisma/dev.db'));
fs.writeFileSync(path.join(root, '.frenchprep-test.json'), JSON.stringify({ format: 'frenchprep-isolated-tests-v1', protectedDatabases }));
const database = path.join(root, 'eval.sqlite');
const copy = value('--db');
if (copy) fs.copyFileSync(copy, database);
const diff = spawnSync(
  process.execPath,
  ['node_modules/prisma/build/index.js', 'migrate', 'diff', ...(copy ? ['--from-url', `file:${database.replaceAll('\\', '/')}`] : ['--from-empty']), '--to-schema-datamodel', 'prisma/schema.prisma', '--script'],
  { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
);
if (diff.status !== 0) throw new Error(diff.stderr || 'Could not prepare the eval database.');
const db = new DatabaseSync(database);
db.exec(diff.stdout);
db.close();

const { FRENCHPREP_BLOCK_AI: _blocked, ...base } = process.env;
const child = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/live-eval-tutor-quiz-check.mts', ...args], {
  env: {
    ...base,
    NODE_ENV: 'test',
    FRENCHPREP_TEST_MODE: '1',
    FRENCHPREP_TEST_ROOT: root,
    FRENCHPREP_TEST_DATABASE_URL: `file:${database.replaceAll('\\', '/')}`,
    FRENCHPREP_EVAL_OUT: out,
  },
  stdio: 'inherit',
});
process.exitCode = child.status ?? 1;
