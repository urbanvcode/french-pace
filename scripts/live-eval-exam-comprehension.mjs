// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunks 13.5 and 13.6 (--expression): the live run of the exam generators, on the engine or on the old code, through
// the real route, with a throwaway database under --data. Spends free Luna calls only: Codex on
// gpt-6-luna, no fallback model, every paid key blank. Needs FRENCHPREP_LIVE_EVAL=1, or --dry-run.
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

const args = process.argv.slice(2).filter(x => x !== '--');
const dryRun = args.includes('--dry-run');
const dataAt = args.indexOf('--data');
const data = dataAt >= 0 ? path.resolve(args[dataAt + 1]) : '';
if (!dryRun && process.env.FRENCHPREP_LIVE_EVAL !== '1') {
  console.error('The live eval spends AI quota. Set FRENCHPREP_LIVE_EVAL=1 to run it, or pass --dry-run to list the cells.');
  process.exit(2);
}
if (!data) throw new Error('Pass --data <a folder for the throwaway database and the reports>.');
fs.mkdirSync(data, { recursive: true });
const root = fs.realpathSync(fs.mkdtempSync(path.join(data, 'run-')));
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
  FRENCHPREP_EVAL_REPORT_DIR: path.join(data, 'reports'),
  // Free Luna only.
  FRENCHPREP_CODEX_MODEL: 'gpt-6-luna',
  FRENCHPREP_CODEX_FALLBACK_MODELS: '',
  GEMINI_API_KEY: '',
  OPENAI_API_KEY: '',
  ANTHROPIC_API_KEY: '',
  ELEVENLABS_API_KEY: '',
};
// --expression runs 13.6's script instead, with the same isolation.
const script = args.includes('--expression') ? 'scripts/live-eval-exam-expression.mts' : args.includes('--listening') ? 'scripts/live-eval-exam-listening.mts' : 'scripts/live-eval-exam-comprehension.mts';
const child = spawnSync(process.execPath, ['--import', 'tsx', script, ...args.filter(x => x !== '--expression' && x !== '--listening')], { env, stdio: 'inherit' });
process.exitCode = child.status ?? 1;
