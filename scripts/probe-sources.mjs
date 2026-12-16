// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Chunk 7.1 follow-up (real link tests): runs the source resolvers alone on real links, with no AI and no
// lesson, and saves what each returned. A throwaway test root under FRENCHPREP_EVAL_WORK; nothing is read from or
// written to learner data. yt-dlp and FFmpeg come from YT_DLP_PATH and FFMPEG_PATH.
//   node scripts/probe-sources.mjs --urls <urls.json> --out <dir> [--only a,b]
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';

const args = process.argv.slice(2);
const work = process.env.FRENCHPREP_EVAL_WORK;
if (!work) throw new Error('FRENCHPREP_EVAL_WORK is required.');
fs.mkdirSync(work, { recursive: true });
const root = fs.realpathSync(fs.mkdtempSync(path.join(work, 'probe-')));
fs.writeFileSync(path.join(root, '.frenchprep-test.json'), JSON.stringify({ format: 'frenchprep-isolated-tests-v1', protectedDatabases: [] }));
const { FRENCHPREP_BLOCK_AI: _blocked, ...base } = process.env;
const env = { ...base, NODE_ENV: 'test', FRENCHPREP_TEST_MODE: '1', FRENCHPREP_TEST_ROOT: root, FRENCHPREP_TEST_DATABASE_URL: `file:${path.join(root, 'unused.sqlite').replaceAll('\\', '/')}` };
const child = spawnSync(process.execPath, ['--import', 'tsx', 'scripts/probe-sources.mts', ...args], { env, stdio: 'inherit' });
process.exitCode = child.status ?? 1;
