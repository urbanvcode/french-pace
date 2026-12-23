// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Browser tests side by side: `npm run test:lanes -- [--lanes 5] <spec files> [--grep …]`.
 * Each lane is a whole isolated run (its own server, database and build folder), so nothing is shared
 * and every test runs as it does alone. Files go to the lanes by how long they took last time.
 */
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const take = (name, fallback) => {
  const at = args.indexOf(name);
  return at < 0 ? fallback : args.splice(at, 2)[1];
};
const wanted = Math.max(1, Number(take("--lanes", "5")) || 5);
const files = args.filter((arg) => arg.endsWith(".spec.ts"));
const rest = args.filter((arg) => !arg.endsWith(".spec.ts"));
const all = files.length ? files : fs.readdirSync("tests/browser").filter((name) => name.endsWith(".spec.ts")).map((name) => `tests/browser/${name}`);

const logs = path.join("test-results-lanes");
fs.mkdirSync(logs, { recursive: true });
const timesFile = path.join(logs, "times.json");
const times = fs.existsSync(timesFile) ? JSON.parse(fs.readFileSync(timesFile, "utf8")) : {};
const weight = (file) => times[path.basename(file)] ?? fs.statSync(file).size / 1000;
const lanes = Array.from({ length: Math.min(wanted, all.length) }, () => ({ files: [], load: 0 }));
for (const file of [...all].sort((a, b) => weight(b) - weight(a))) {
  const lane = lanes.reduce((least, one) => (one.load < least.load ? one : least));
  lane.files.push(file);
  lane.load += weight(file);
}

const seconds = (text) => {
  const [, amount, unit] = text.match(/\(([\d.]+)(ms|s|m)\)\s*$/) ?? [];
  return amount ? Number(amount) * { ms: 0.001, s: 1, m: 60 }[unit] : 0;
};
// The dev servers rewrite these two; put them back as they were found.
const kept = ["next-env.d.ts", "tsconfig.json"].map((file) => [file, fs.readFileSync(file)]);
const started = Date.now();
const failures = [];
let passed = 0;
const spent = {};
const codes = await Promise.all(
  lanes.map(
    (lane, index) =>
      new Promise((resolve) => {
        const log = fs.createWriteStream(path.join(logs, `lane-${index + 1}.txt`));
        const env = { ...process.env, FRENCHPREP_E2E_DIST: index ? `.next-e2e-${"abcdefgh"[index]}` : ".next-e2e" };
        const child = spawn(process.execPath, ["scripts/run-isolated-tests.mjs", "browser", ...lane.files, ...rest, `--output=${path.join(logs, `lane-${index + 1}`)}`], { env });
        let left = "";
        const read = (data) => {
          log.write(data);
          const lines = (left + data).split(/\r?\n/);
          left = lines.pop();
          for (const line of lines) {
            const [, mark, file] = line.match(/^\s+(ok|x|✓|✘)\s+\d+ .*?([\w.-]+\.spec\.ts):/) ?? [];
            if (!mark) continue;
            spent[file] = (spent[file] ?? 0) + seconds(line);
            if (mark === "ok" || mark === "✓") passed++;
            else {
              failures.push(line.trim());
              console.log(`${index + 1}: ${line.trim()}`);
            }
          }
        };
        child.stdout.on("data", read);
        child.stderr.on("data", read);
        child.on("close", (code) => {
          log.end();
          console.log(`Lane ${index + 1} done after ${Math.round((Date.now() - started) / 1000)} s`);
          resolve(code ?? 1);
        });
      }),
  ),
);
for (const [file, bytes] of kept) if (!fs.readFileSync(file).equals(bytes)) fs.writeFileSync(file, bytes);
// A filtered run says nothing about a whole file's time.
if (!rest.some((arg) => arg.startsWith("--grep"))) fs.writeFileSync(timesFile, JSON.stringify({ ...times, ...spent }, null, 1));
console.log(`${passed} passed, ${failures.length} failed in ${Math.round((Date.now() - started) / 1000)} s. Details: ${logs}`);
process.exitCode = codes.some(Boolean) ? 1 : 0;
