// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Runs the caption punctuation pass alone on saved caption rows (a probe-sources.mjs result file), with one real
// Luna call per window, and says where a reply's words differ from the source. Needs FRENCHPREP_LIVE_EVAL=1.
//   FRENCHPREP_LIVE_EVAL=1 FRENCHPREP_EVAL_WORK=<dir> node scripts/probe-punctuation.mjs <probe.json> <out.json>
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';

if (process.env.FRENCHPREP_LIVE_EVAL !== '1') {
  console.error('A live run spends AI quota. Set FRENCHPREP_LIVE_EVAL=1.');
  process.exit(2);
}
const work = process.env.FRENCHPREP_EVAL_WORK;
if (!work) throw new Error('FRENCHPREP_EVAL_WORK is required.');
fs.mkdirSync(work, { recursive: true });
const root = fs.realpathSync(fs.mkdtempSync(path.join(work, 'punct-')));
fs.writeFileSync(path.join(root, '.frenchprep-test.json'), JSON.stringify({ format: 'frenchprep-isolated-tests-v1', protectedDatabases: [] }));
// The call queue keeps its rows in the database, so the probe has an empty one with the app's schema.
const diff = spawnSync(process.execPath, ['node_modules/prisma/build/index.js', 'migrate', 'diff', '--from-empty', '--to-schema-datamodel', 'prisma/schema.prisma', '--script'], { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
if (diff.status !== 0) throw new Error(diff.stderr || 'Could not prepare the probe database.');
const database = path.join(root, 'probe.sqlite');
const db = new DatabaseSync(database);
db.exec(diff.stdout);
db.close();
const { FRENCHPREP_BLOCK_AI: _blocked, ...base } = process.env;
const env = { ...base, NODE_ENV: 'test', FRENCHPREP_TEST_MODE: '1', FRENCHPREP_TEST_ROOT: root, FRENCHPREP_TEST_DATABASE_URL: `file:${database.replaceAll('\\', '/')}` };
const child = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/probe-punctuation.mts', ...process.argv.slice(2)], { env, stdio: 'inherit' });
process.exitCode = child.status ?? 1;
