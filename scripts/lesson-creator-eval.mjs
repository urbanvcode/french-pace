// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk 6.7: a small live sample of the creator's three routes on the recipes (Luna, codex-cli), through
// the same route handlers the app calls, with the three lesson-creator flags on v2 (or with --legacy: the
// old path on the same cells, for a baseline). Same isolation as scripts/live-eval.mjs: a throwaway
// database under fp-work. Spends Luna calls, so it needs FRENCHPREP_LIVE_EVAL=1. No audio, no other provider.
//   FRENCHPREP_LIVE_EVAL=1 node scripts/lesson-creator-eval.mjs --label sample [--only reading-1,writing-2] [--legacy]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const args = process.argv.slice(2).filter(x => x !== '--');
if (process.env.FRENCHPREP_LIVE_EVAL !== '1') {
  console.error('A live run spends AI quota. Set FRENCHPREP_LIVE_EVAL=1.');
  process.exit(2);
}
const work = process.env.FRENCHPREP_EVAL_WORK || path.resolve('..', '6.7-data');
fs.mkdirSync(work, { recursive: true });
const root = fs.realpathSync(fs.mkdtempSync(path.join(work, 'run-')));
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
  FRENCHPREP_EVAL_REPORT_DIR: path.join(work, 'reports'),
  ...(process.argv.includes("--legacy") ? {} : { FRENCHPREP_ENGINE_LESSON_READING: "v2", FRENCHPREP_ENGINE_LESSON_WRITING: "v2", FRENCHPREP_ENGINE_LESSON_SPEAKING: "v2" }),
};
const child = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/lesson-creator-eval.mts', ...args], { env, stdio: 'inherit' });
process.exitCode = child.status ?? 1;
