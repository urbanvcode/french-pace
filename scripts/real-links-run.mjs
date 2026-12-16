// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// The real-link gate in one command: 1 RFI show and 6 public YouTube videos, one lesson at a time,
// through the real build code, on a SQLite-backup copy of the overhaul database. It spends Luna
// calls (codex-cli only), about 90 in all, and needs yt-dlp and FFmpeg from the test tools folder.
//   node scripts/real-links-run.mjs                      the 7 lessons, label "clean"
//   node scripts/real-links-run.mjs --label busy         another label for the report
//   node scripts/real-links-run.mjs --only rfi-jff,...   some of them (ids in scripts/real-links-urls.json)
//   node scripts/real-links-run.mjs --check              checks the tools, the database copy and the links file, spends nothing
// Timings are only clean if nothing else is using Luna while it runs. Results: real-links-data\reports\
// (the summary, per link) and real-links-data\lessons-<label>\ (each saved lesson, to be read). Nothing
// downloaded is kept in the repository.
// Settings, all optional: YT_DLP_PATH, FFMPEG_PATH (default: fp-work\tools), FRENCHPREP_EVAL_SOURCE_DB
// (the database to copy, opened read-only), FRENCHPREP_REAL_LINKS_DATA (default: fp-work\real-links-data).
import fs from 'node:fs';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { DatabaseSync, backup } from 'node:sqlite';

const args = process.argv.slice(2);
const option = (name, fallback) => (args.includes(name) ? args[args.indexOf(name) + 1] : fallback);
const label = option('--label', 'clean');
const fpWork = path.resolve('..');
const data = process.env.FRENCHPREP_REAL_LINKS_DATA || path.join(fpWork, 'real-links-data');
const ytDlp = process.env.YT_DLP_PATH || path.join(fpWork, 'tools', 'yt-dlp', 'yt-dlp.exe');
const ffmpeg =
  process.env.FFMPEG_PATH ||
  (() => {
    const folder = path.join(fpWork, 'tools', 'ffmpeg');
    const build = fs.existsSync(folder) ? fs.readdirSync(folder).find((name) => name.startsWith('ffmpeg-')) : undefined;
    return build ? path.join(folder, build, 'bin', 'ffmpeg.exe') : '';
  })();
for (const [name, file] of [['yt-dlp', ytDlp], ['FFmpeg', ffmpeg]])
  if (!file || !fs.existsSync(file)) throw new Error(`${name} not found at "${file}". Set ${name === 'yt-dlp' ? 'YT_DLP_PATH' : 'FFMPEG_PATH'}.`);

fs.mkdirSync(data, { recursive: true });
// A fresh backup each run, so every run starts from the same kind of database. The source is only read.
const sourceDb = process.env.FRENCHPREP_EVAL_SOURCE_DB || path.resolve('..', '..', 'french-prep-competences', 'prisma', 'dev.db');
const copy = path.join(data, `copy-${label}.db`);
fs.rmSync(copy, { force: true });
const source = new DatabaseSync(sourceDb, { readOnly: true });
await backup(source, copy);
source.close();

const urls = path.resolve('scripts', 'real-links-urls.json');
if (args.includes('--check')) {
  const version = (file, flag) => spawnSync(file, [flag], { encoding: 'utf8' }).stdout.split('\n')[0];
  const rows = JSON.parse(fs.readFileSync(urls, 'utf8'));
  console.log(`yt-dlp ${version(ytDlp, '--version')}`);
  console.log(version(ffmpeg, '-version'));
  console.log(`database copy ${copy} (${fs.statSync(copy).size} bytes)`);
  console.log(`${rows.length} links: ${rows.map((r) => r.id).join(', ')}`);
  console.log('Ready. A run takes about 25 to 30 minutes and about 90 Luna calls.');
  fs.rmSync(copy, { force: true });
  process.exit(0);
}
const env = {
  ...process.env,
  FRENCHPREP_LIVE_EVAL: '1',
  YT_DLP_PATH: ytDlp,
  FFMPEG_PATH: ffmpeg,
  FRENCHPREP_EVAL_WORK: path.join(data, 'work'),
  FRENCHPREP_EVAL_DB_COPY: copy,
  FRENCHPREP_EVAL_DUMP_DIR: path.join(data, `lessons-${label}`),
};
const only = option('--only', '');
console.log(`Real-link run "${label}": ${only || 'all 7'}, one at a time. Do not use Luna meanwhile if the timings should be clean.`);
const child = spawnSync(
  process.execPath,
  ['scripts/live-eval-link-lesson.mjs', '--urls', urls, '--label', label, '--parallel', '1', '--max-calls', '200', ...(only ? ['--only', only] : [])],
  { env, stdio: 'inherit' },
);
fs.rmSync(copy, { force: true });
process.exitCode = child.status ?? 1;
