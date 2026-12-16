// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Import check (chunk 14.2): which files under src/ nothing reaches.
//
//   node scripts/import-check.mjs                 unreachable files, grouped
//   node scripts/import-check.mjs Name other.ts   evidence for named candidates
//
// "Reached" means: imported (static, dynamic `import()`, `require`, CSS `@import`/`composes`)
// from a Next entry point (any page, layout, route, error, loading, not-found, template under
// src/app, plus src/instrumentation.ts and src/proxy.ts), following imports transitively.
// Scripts and tests are separate roots, so a file only they reach is reported as such.
// For each named candidate it also lists every text mention of its base name anywhere in
// src, scripts, tests, prisma and the config files, so string references and dynamic loads
// that a parser misses still show up. A name with no reach and no mention is safe to remove.
import fs from "node:fs";
import path from "node:path";

const root = process.cwd();
const exts = [".ts", ".tsx", ".mts", ".mjs", ".js", ".jsx", ".css", ".json"];
const walk = (dir) =>
  fs.existsSync(dir)
    ? fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => {
        const p = path.join(dir, d.name);
        if (d.isDirectory()) return d.name === "node_modules" || d.name.startsWith(".next") ? [] : walk(p);
        return exts.includes(path.extname(d.name)) ? [p] : [];
      })
    : [];
const rel = (p) => path.relative(root, p).replaceAll("\\", "/");

const srcFiles = walk(path.join(root, "src"));
const scriptFiles = walk(path.join(root, "scripts"));
const testFiles = walk(path.join(root, "tests"));
const otherRoots = ["prisma", "playwright.config.ts", "playwright.schedule.config.ts", "next.config.ts", "postcss.config.mjs"]
  .map((p) => path.join(root, p))
  .flatMap((p) => (fs.existsSync(p) && fs.statSync(p).isDirectory() ? walk(p) : fs.existsSync(p) ? [p] : []));

function resolve(from, spec) {
  let base;
  if (spec.startsWith("@/")) base = path.join(root, "src", spec.slice(2));
  else if (spec.startsWith(".")) base = path.resolve(path.dirname(from), spec);
  else return null;
  const tries = [base, ...exts.map((e) => base + e), ...exts.map((e) => path.join(base, "index" + e))];
  // `.js` written for a `.ts` file
  if (/\.(m?js)$/.test(base)) tries.push(base.replace(/\.(m?)js$/, ".$1ts"), base.replace(/\.js$/, ".tsx"));
  return tries.find((t) => fs.existsSync(t) && fs.statSync(t).isFile()) ?? null;
}

const importRe = [
  /\bimport\s+(?:type\s+)?(?:[^'"`;]*?\sfrom\s+)?["']([^"']+)["']/g,
  /\bexport\s+(?:type\s+)?[^'"`;]*?\sfrom\s+["']([^"']+)["']/g,
  /\bimport\(\s*["'`]([^"'`]+)["'`]\s*\)/g,
  /\brequire\(\s*["']([^"']+)["']\s*\)/g,
  /@import\s+(?:url\()?["']([^"']+)["']/g,
  /composes:[^;]*from\s+["']([^"']+)["']/g,
  // import(repo + "db.ts") in scripts: a relative path built from a base URL
  /\+\s*["']([\w./-]+\.(?:ts|tsx|mts|mjs))["']/g,
];
const edges = new Map();
function importsOf(file) {
  if (edges.has(file)) return edges.get(file);
  const text = fs.readFileSync(file, "utf8");
  const out = new Set();
  for (const re of importRe)
    for (const m of text.matchAll(re)) {
      let spec = m[1];
      if (re === importRe[6]) {
        // only meaningful next to a src/lib base; try both
        for (const b of ["src/lib/", "src/"]) {
          const r = resolve(path.join(root, "x"), "./" + b + spec);
          if (r) out.add(r);
        }
        continue;
      }
      const r = resolve(file, spec);
      if (r) out.add(r);
    }
  edges.set(file, out);
  return out;
}
function reach(starts) {
  const seen = new Set();
  const stack = [...starts];
  while (stack.length) {
    const f = stack.pop();
    if (seen.has(f)) continue;
    seen.add(f);
    for (const n of importsOf(f)) stack.push(n);
  }
  return seen;
}

const entryRe = /[\\/]src[\\/]app[\\/](?:.*[\\/])?(page|layout|route|error|loading|not-found|template|default|global-error|opengraph-image|icon|apple-icon|manifest|sitemap|robots)\.(tsx?|jsx?)$/;
const appEntries = srcFiles.filter((f) => entryRe.test(f) || /src[\\/](instrumentation|proxy|middleware)\.ts$/.test(f));
// Next also serves src/app/globals.css through the root layout's import, and metadata files.
const app = reach(appEntries);
const scripts = reach(scriptFiles);
const tests = reach(testFiles);
const others = reach(otherRoots);

const names = process.argv.slice(2);
const mentionPool = [...srcFiles, ...scriptFiles, ...testFiles, ...otherRoots];
const textOf = new Map(mentionPool.map((f) => [f, fs.readFileSync(f, "utf8")]));

if (!names.length) {
  const groups = { "only scripts": [], "only tests": [], "scripts and tests": [], "nothing": [] };
  for (const f of srcFiles) {
    if (app.has(f)) continue;
    const s = scripts.has(f) || others.has(f), t = tests.has(f);
    groups[s && t ? "scripts and tests" : s ? "only scripts" : t ? "only tests" : "nothing"].push(rel(f));
  }
  console.log(`entry points: ${appEntries.length}; src files: ${srcFiles.length}; reached by the app: ${[...app].filter((f) => srcFiles.includes(f)).length}`);
  for (const [k, v] of Object.entries(groups)) {
    console.log(`\n## src files the app never reaches, reached by ${k}: ${v.length}`);
    for (const f of v.sort()) console.log("  " + f);
  }
} else {
  for (const n of names) {
    const file = srcFiles.find((f) => rel(f) === n || rel(f).endsWith("/" + n) || path.basename(f, path.extname(f)) === n);
    const base = file ? path.basename(file, path.extname(file)) : n;
    const word = new RegExp(`\\b${base.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\b`);
    const mentions = [];
    for (const [f, t] of textOf) {
      if (f === file) continue;
      const lines = t.split("\n");
      lines.forEach((l, i) => word.test(l) && mentions.push(`${rel(f)}:${i + 1}: ${l.trim().slice(0, 140)}`));
    }
    const importers = file ? [...edges].filter(([, s]) => s.has(file)).map(([f]) => rel(f)) : [];
    console.log(`\n### ${n}${file ? ` (${rel(file)})` : " (no file: a symbol)"}`);
    if (file) console.log(`reached by app: ${app.has(file)}, scripts: ${scripts.has(file) || others.has(file)}, tests: ${tests.has(file)}`);
    console.log(`importers: ${importers.length ? importers.join(", ") : "none"}`);
    console.log(`text mentions outside the file: ${mentions.length}`);
    for (const m of mentions.slice(0, 40)) console.log("  " + m);
    if (mentions.length > 40) console.log(`  … ${mentions.length - 40} more`);
  }
}
