#!/usr/bin/env node
// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Puts together the program folder that the Windows installer and the portable zip ship.
 * Run it after `npm run build` and `npm prune --omit=dev`, in a clean checkout (the release
 * workflow does exactly that). It never reads a learner's data: no data/, no dev.db, no .env files,
 * no generated audio, no build cache.
 *
 *   node scripts/build-release.mjs --out dist/FrenchPace [--node runtime/node] [--python runtime/python]
 *
 * --node and --python are folders copied to runtime/node and runtime/python inside the package.
 */
import fs from "node:fs";
import path from "node:path";

const args = process.argv.slice(2);
const option = (name) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 ? args[i + 1] : undefined;
};
const root = process.cwd();
const out = path.resolve(option("out") || "dist/FrenchPace");
const distDir = option("next-dist") || ".next";

if (!fs.existsSync(path.join(root, distDir, "BUILD_ID")))
  throw new Error(`No production build in ${distDir}. Run "npm run build" first.`);
if (fs.existsSync(out)) throw new Error(`${out} already exists. Choose an empty folder.`);

/** Never shipped, wherever it appears. */
const NEVER = [
  /(^|[\\/])\.env(\..*)?$/,
  /\.db(-journal|-wal|-shm)?$/,
  /(^|[\\/])\.git([\\/]|$)/,
];
const skip = (rel) => NEVER.some((rule) => rule.test(rel));

function copy(from, to, filter = () => true) {
  const source = path.join(root, from);
  if (!fs.existsSync(source)) throw new Error(`Missing ${from}`);
  fs.cpSync(source, path.join(out, to ?? from), {
    recursive: true,
    filter: (file) => {
      const rel = path.relative(root, file);
      return !skip(rel) && filter(rel.replace(/\\/g, "/"));
    },
  });
}

fs.mkdirSync(out, { recursive: true });
for (const file of [
  "package.json",
  "package-lock.json",
  "next.config.ts",
  "LICENSE",
  "THIRD-PARTY-NOTICES.md",
  "README.md",
  "CHANGELOG.md",
  "PRIVACY.md",
  "TERMS.md",
  "INSTALL.md",
  "SECURITY.md",
  "SUPPORT.md",
  // Aide's film and its poster (/api/help/film).
  "docs/media/frenchpace-feature-tour.mp4",
  "docs/media/tour-poster.png",
])
  copy(file);

copy(
  distDir,
  ".next",
  // Trace files (.nft.json) only matter to cloud hosts, and are most of the build's size.
  (rel) => !/^[^/]+\/(cache|dev|trace|types)(\/|$)/.test(rel) && !rel.endsWith(".nft.json"),
);
copy("public", "public", (rel) => !/^public\/(design-samples|audio\/news)(\/|$)/.test(rel));
copy("prisma/schema.prisma");
copy("prisma/migrations");
// The offline starter pack (« Démo »): a new install adds it on its first visit.
copy("starter");
fs.mkdirSync(path.join(out, "scripts"), { recursive: true });
for (const file of fs.readdirSync(path.join(root, "scripts")))
  if (file === "db-upgrade.mjs" || file.endsWith(".py")) copy(`scripts/${file}`);
// Type declarations and source maps are never run. Leaving them out keeps about 28,000 files and
// the longest paths (some over Windows' 260 characters once installed) out of the package.
copy(
  "node_modules",
  "node_modules",
  (rel) =>
    !/^node_modules\/\.cache(\/|$)/.test(rel) &&
    !/\.(?:d\.[cm]?ts|map)$/.test(rel) &&
    // The ElevenLabs SDK is bundled into .next's server chunks, never loaded from here; its own
    // folder holds paths of about 300 characters once installed, which Windows refuses.
    !/^node_modules\/@elevenlabs(\/|$)/.test(rel),
);

for (const file of ["FrenchPace.ps1", "FrenchPace.vbs"]) copy(`packaging/windows/${file}`, file);
fs.writeFileSync(path.join(out, "FrenchPace.ico"), pngToIco(path.join(root, "public/brand/app-icon-light-192.png")));

for (const [name, target] of [
  ["node", "runtime/node"],
  ["python", "runtime/python"],
]) {
  const from = option(name);
  if (from) fs.cpSync(path.resolve(from), path.join(out, target), { recursive: true });
}

// Last check: nothing private slipped in.
const leaks = [];
(function walk(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    const rel = path.relative(out, full).replace(/\\/g, "/");
    if (entry.isDirectory()) {
      if (/^(data|private|tmp|exports|test-results)$/.test(rel)) leaks.push(rel);
      walk(full);
    } else if (skip(rel)) leaks.push(rel);
  }
})(out);
if (leaks.length) throw new Error(`Private files in the package:\n${leaks.join("\n")}`);

const version = JSON.parse(fs.readFileSync(path.join(root, "package.json"), "utf8")).version;
console.log(`FrenchPace ${version} packaged in ${out}`);

/** A Windows icon holding one PNG (Windows Vista and later read PNG icons). */
function pngToIco(file) {
  const png = fs.readFileSync(file);
  const width = png.readUInt32BE(16);
  const height = png.readUInt32BE(20);
  const head = Buffer.alloc(22);
  head.writeUInt16LE(0, 0);
  head.writeUInt16LE(1, 2);
  head.writeUInt16LE(1, 4);
  head.writeUInt8(width >= 256 ? 0 : width, 6);
  head.writeUInt8(height >= 256 ? 0 : height, 7);
  head.writeUInt16LE(1, 10);
  head.writeUInt16LE(32, 12);
  head.writeUInt32LE(png.length, 14);
  head.writeUInt32LE(22, 18);
  return Buffer.concat([head, png]);
}
