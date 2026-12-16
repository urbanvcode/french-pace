// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Opt-in eval of real AI generation. It spends the learner's AI quota, so it needs
// FRENCHPREP_LIVE_EVAL=1 and stops at a call budget. All data goes to a throwaway
// database; reports go to data/eval-reports. See private/docs/overhaul/PLAN.md, Chunk 1.2.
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
const child = spawnSync(process.execPath, ['--import', 'tsx', args.includes('--word-hover') ? 'scripts/live-eval-word-hover.mts' : args.includes('--writing-judgement') ? 'scripts/live-eval-writing-judgement.mts' : args.includes('--writing-marking') ? 'scripts/live-eval-writing-marking.mts' : args.includes('--link-questions') ? 'scripts/live-eval-link-questions.mts' : args.includes('--reading') ? 'scripts/live-eval-reading.mts' : args.includes('--review') ? 'scripts/live-eval-review.mts' : args.includes('--question-fit') ? 'scripts/live-eval-question-fit.mts' : args.includes('--listening-reread') ? 'scripts/live-eval-listening-reread.mts' : args.includes('--listening-spares') ? 'scripts/live-eval-listening-spares.mts' : args.includes('--listening-audit-seeded') ? 'scripts/live-eval-listening-audit-seeded.mts' : args.includes('--listening-seeded') ? 'scripts/live-eval-listening-seeded.mts' : args.includes('--listening-gate') ? 'scripts/live-eval-listening-gate.mts' : args.includes('--listening') ? 'scripts/live-eval-listening.mts' : args.includes('--questions') ? 'scripts/live-eval-questions.mts' : 'scripts/live-eval-run.mts', ...args.filter(x => x !== '--word-hover' && x !== '--writing-marking' && x !== '--writing-judgement' && x !== '--link-questions' && x !== '--reading' && x !== '--questions' && x !== '--review' && x !== '--listening' && x !== '--listening-gate' && x !== '--listening-seeded' && x !== '--listening-spares' && x !== '--listening-reread' && x !== '--question-fit' && x !== '--listening-audit-seeded')], { env, stdio: 'inherit' });
process.exitCode = child.status ?? 1;
