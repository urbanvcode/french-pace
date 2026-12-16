// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk 7.6: the gate for the whole link lesson flow (source, questions, translations, vocabulary,
// connectors) on real links, through the same functions the routes call, with link-lesson on v2.
// Same isolation as scripts/live-eval.mjs: a throwaway database under fp-work. Spends Luna calls
// (codex-cli only) unless --fake: needs FRENCHPREP_LIVE_EVAL=1 for a live run. --fake uses a fake
// connection and the texts in the file, and touches no network.
//   FRENCHPREP_LIVE_EVAL=1 node scripts/live-eval-link-lesson.mjs --urls <urls.json> --label gate [--parallel 3] [--max-calls 400]
//   node scripts/live-eval-link-lesson.mjs --fake --urls <urls-with-text.json>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const args = process.argv.slice(2).filter(x => x !== '--');
const fake = args.includes('--fake');
if (!fake && process.env.FRENCHPREP_LIVE_EVAL !== '1') {
  console.error('A live run spends AI quota. Set FRENCHPREP_LIVE_EVAL=1, or pass --fake.');
  process.exit(2);
}
const work = process.env.FRENCHPREP_EVAL_WORK || path.resolve('..', '7.6-data');
fs.mkdirSync(work, { recursive: true });
const root = fs.realpathSync(fs.mkdtempSync(path.join(work, 'run-')));
const worktrees = spawnSync('git', ['worktree', 'list', '--porcelain'], { encoding: 'utf8' }).stdout || '';
const protectedDatabases = worktrees.split('\n').filter(x => x.startsWith('worktree ')).map(x => path.join(x.slice(9).trim(), 'prisma/dev.db'));
fs.writeFileSync(path.join(root, '.frenchprep-test.json'), JSON.stringify({ format: 'frenchprep-isolated-tests-v1', protectedDatabases }));
const database = path.join(root, 'eval.sqlite');
// FRENCHPREP_EVAL_DB_COPY: start from a SQLite-backup copy of a real database (made elsewhere) brought to
// this schema, instead of an empty one. The copy is only read; the run works on a second file.
const copy = process.env.FRENCHPREP_EVAL_DB_COPY;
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
const env = {
  ...base,
  NODE_ENV: 'test',
  FRENCHPREP_TEST_MODE: '1',
  FRENCHPREP_TEST_ROOT: root,
  FRENCHPREP_TEST_DATABASE_URL: `file:${database.replaceAll('\\', '/')}`,
  FRENCHPREP_EVAL_REPORT_DIR: path.join(work, 'reports'),
};
const child = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/live-eval-link-lesson.mts', ...args], { env, stdio: 'inherit' });
process.exitCode = child.status ?? 1;
