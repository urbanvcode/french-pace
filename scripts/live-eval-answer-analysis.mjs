// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk 11.2: the analysis recipe on real attempts. All data is a backup copy of a real database,
// opened read-only and written only to a new folder; the source is never written to.
//
//   node scripts/live-eval-answer-analysis.mjs --db <dev.db> --out <folder> --dry-run      no AI: every attempt, states only
//   FRENCHPREP_LIVE_EVAL=1 node scripts/live-eval-answer-analysis.mjs --db <dev.db> --out <folder> --questions 30
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync, backup } from 'node:sqlite';

const args = process.argv.slice(2).filter((x) => x !== '--');
const value = (name) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const dryRun = args.includes('--dry-run');
if (!dryRun && process.env.FRENCHPREP_LIVE_EVAL !== '1') {
  console.error('The live eval spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it, or pass --dry-run.');
  process.exit(2);
}
const source = value('--db');
const out = value('--out');
if (!source || !out) throw new Error('--db and --out are required.');

fs.mkdirSync(out, { recursive: true });
const root = fs.realpathSync(fs.mkdtempSync(path.join(out, 'run-')));
const worktrees = spawnSync('git', ['worktree', 'list', '--porcelain'], { encoding: 'utf8' }).stdout || '';
const protectedDatabases = [
  path.resolve(source),
  ...worktrees.split('\n').filter((x) => x.startsWith('worktree ')).map((x) => path.join(x.slice(9).trim(), 'prisma/dev.db')),
];
fs.writeFileSync(path.join(root, '.frenchprep-test.json'), JSON.stringify({ format: 'frenchprep-isolated-tests-v1', protectedDatabases }));
const database = path.join(root, 'attempts.sqlite');
const reader = new DatabaseSync(source, { readOnly: true });
await backup(reader, database);
reader.close();

// The copy may be behind this branch: only additive tables are added, and only to the copy.
const url = `file:${database.replaceAll('\\', '/')}`;
const diff = spawnSync(
  process.execPath,
  ['node_modules/prisma/build/index.js', 'migrate', 'diff', '--from-url', url, '--to-schema-datamodel', 'prisma/schema.prisma', '--script'],
  { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 },
);
if (diff.status !== 0) throw new Error(diff.stderr || 'Could not compare the copy with this branch.');
const copy = new DatabaseSync(database);
if (/DROP|RedefineTables/u.test(diff.stdout)) console.error('The copy differs by more than added tables; only added tables are applied.');
const statements = diff.stdout.split(';').map((statement) => statement.replace(/^\s*(--.*\s*)*/u, ''));
for (const statement of statements.filter((line) => line.startsWith('CREATE '))) copy.exec(statement);
copy.close();

const { FRENCHPREP_BLOCK_AI: _blocked, ...base } = process.env;
const child = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/live-eval-answer-analysis.mts', ...args], {
  env: {
    ...base,
    NODE_ENV: 'test',
    FRENCHPREP_TEST_MODE: '1',
    FRENCHPREP_TEST_ROOT: root,
    FRENCHPREP_TEST_DATABASE_URL: url,
    FRENCHPREP_ENGINE_ANSWER_ANALYSIS: 'v2',
    ...(dryRun ? { FRENCHPREP_BLOCK_AI: '1' } : {}),
    FRENCHPREP_EVAL_OUT: path.resolve(out),
  },
  stdio: 'inherit',
});
process.exitCode = child.status ?? 1;
