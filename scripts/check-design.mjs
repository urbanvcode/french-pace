// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
// Design-system ratchet (Chunk 9.1a, rules from private/docs/overhaul/VISUAL-AUDIT.md section 7.6).
//
//   npm run check:design             fails when any file exceeds its count in design-baseline.json
//   npm run check:design -- --update lowers the baseline to today's counts; never raises one
//   npm run check:design -- --init   writes a first baseline; refuses if one already exists
//   npm run check:design -- --self-test  proves every rule and the ratchet logic fire
//
// A file's count may only go down, and a file not in the baseline starts at zero. There is no
// flag that raises a count: if one has to rise, that is a reviewed hand edit of the JSON.
import fs from 'node:fs';
import path from 'node:path';
import assert from 'node:assert/strict';
import { fileURLToPath } from 'node:url';
import { allowed, contextAt } from './check-green.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const defaultBaseline = path.join(root, 'scripts/design-baseline.json');

export const RULES = {
  'colour-literal': 'hard-coded colour; use a token from src/styles/tokens.css',
  'tailwind-palette': 'Tailwind palette class; use a token',
  'backdrop-filter': 'backdrop-filter outside src/styles/materials.css; use a material',
  'raw-button': 'raw <button>; use ControlButton or TooltipButton',
  'direct-icon': 'direct Lucide import of an icon src/components/ui/icons.ts owns (or a retired name)',
  'ai-icon': 'AI mark imported directly; use AiIcon from src/components/ui/icons.ts',
  'inline-colour': 'colour literal inside an inline style',
  'skill-hex': 'a competence colour repeated outside src/lib/skill-appearance.ts',
};

// The design system's own files are where literals and icon imports belong.
// kept-colours.css: the old screens' colours moved out of globals.css unchanged (14.2a); never added to.
const COLOUR_SOURCES = new Set(['src/styles/tokens.css', 'src/styles/materials.css', 'src/styles/kept-colours.css', 'src/lib/skill-appearance.ts']);
// The one approved exception (the user, 2026-11-12, 14.2a): the three colours drawn inside the
// generated SVG exam pictures in exam-audio.ts. They are picture content saved into the image
// files, not page styling, so no token can reach them.
const APPROVED_COLOUR_EXCEPTIONS = new Set(['src/lib/server/exam-audio.ts']);
const SKILL_SOURCES = new Set(['src/styles/tokens.css', 'src/lib/skill-appearance.ts']);
const ICON_SOURCES = new Set(['src/components/ui/icons.ts', 'src/components/ui/skill-icons.ts']);
// Shared controls may hold a <button>; audit 7.6 names these as the alternatives to a raw one.
const BUTTON_IMPLEMENTATIONS = new Set(['src/components/ui/ControlButton.tsx', 'src/components/ui/TooltipButton.tsx', 'src/components/ui/AnswerRow.tsx', 'src/components/ui/Chip.tsx', 'src/components/ui/Popover.tsx', 'src/components/ui/Tabs.tsx', 'src/components/ui/SurfaceButton.tsx']);
// The old word-card previews, kept but not held to the rules (audit 6.5). The 9.1b samples are held
// to them: "never hardcode a visual" (the user, 2026-11-05) covers samples too.
const isExcluded = file => file.startsWith('src/app/design/word-card/');

// Every AI mark in audit 3.3. BotMessageSquare stays legal only through TutorNavIcon.
const AI_MARKS = new Set(['Sparkles', 'Sparkle', 'WandSparkles', 'Wand2', 'Wand', 'Bot', 'BotMessageSquare', 'BrainCircuit', 'Brain', 'Cpu', 'Zap']);
// Old names and second spellings of icons that icons.ts owns (audit 3.1 and 7.3).
const RETIRED = new Set(['Loader2', 'CheckCircle2', 'CircleCheck', 'AlertTriangle']);

const COLOUR = /(?<![\w&-])#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})\b(?!\|)|\b(?:rgba?|hsla?|hwb|oklch|lch)\(/gi;
const TAILWIND = /\b(?:bg|text|border|ring|from|via|to|fill|stroke|divide|outline|decoration|accent|caret|shadow|placeholder)-(?:slate|gray|zinc|neutral|stone|red|orange|amber|yellow|lime|green|emerald|teal|cyan|sky|blue|indigo|violet|purple|fuchsia|pink|rose)-\d{2,3}\b/g;
const BACKDROP = /(?:-webkit-)?backdrop-filter\s*:|\b(?:Webkit|webkit)?[bB]ackdropFilter\s*:/g;
const LUCIDE_NAMED = /import\s+(type\s+)?\{([^}]*)\}\s+from\s+["']lucide-react["']/g;
const LUCIDE_NAMESPACE = /import\s+\*\s+as\s+\w+\s+from\s+["']lucide-react["']/g;

/** Blanks comments without moving offsets, so line numbers stay true. */
export function maskComments(file, source) {
  const blank = s => s.replace(/[^\n]/g, ' ');
  let scan = source.replace(/\/\*[\s\S]*?\*\//g, blank);
  if (!file.endsWith('.css')) scan = scan.replace(/(?<![:"'`\\])\/\/[^\n]*/g, blank);
  return scan;
}

export function readOwnedIcons(source) {
  const owned = new Set();
  for (const block of source.matchAll(/export\s*\{([^}]*)\}\s*from\s*["']lucide-react["']/g)) {
    for (const part of block[1].split(',')) {
      const name = part.trim().split(/\s+as\s+/)[0];
      if (name) owned.add(name);
    }
  }
  return owned;
}

// Today's values were hand-copied into screens. These stay counted until 9.1c removes the copies.
const RETIRED_SKILL_HEX = ['#497bd0', '#ab64bb', '#398676', '#bc793c', '#7973ca', '#bd607f'];

export function readSkillTones(source) {
  const block = source.match(/skillTones\s*=\s*\{([\s\S]*?)\}\s*as const/)?.[1] ?? '';
  return [...block.matchAll(/(?:light|dark):\s*"(#[\da-f]+)"/gi)].map(m => m[1].toLowerCase());
}

export function readSkillHex(source) {
  return new Set([...readSkillTones(source), ...RETIRED_SKILL_HEX]);
}

/** Returns { rule: [line, ...] } for one file. Pure, so the self-test can feed it fixtures. */
export function scanSource(file, source, { ownedIcons, skillHex }) {
  const hits = Object.fromEntries(Object.keys(RULES).map(rule => [rule, []]));
  if (isExcluded(file)) return hits;
  const scan = maskComments(file, source);
  const lineAt = index => source.slice(0, index).split('\n').length;
  const isAllowed = (index, colour) => !!allowed({ file, context: contextAt(file, source, scan, index), color: colour });

  const colours = [...scan.matchAll(COLOUR)];
  for (const match of colours) {
    const value = match[0].toLowerCase();
    if (!COLOUR_SOURCES.has(file) && !APPROVED_COLOUR_EXCEPTIONS.has(file) && !isAllowed(match.index, value)) hits['colour-literal'].push(lineAt(match.index));
    if (!SKILL_SOURCES.has(file) && skillHex.has(value)) hits['skill-hex'].push(lineAt(match.index));
  }
  for (const match of scan.matchAll(TAILWIND)) hits['tailwind-palette'].push(lineAt(match.index));
  if (file !== 'src/styles/materials.css') {
    for (const match of scan.matchAll(BACKDROP)) hits['backdrop-filter'].push(lineAt(match.index));
  }
  if (file.endsWith('.tsx')) {
    if (!BUTTON_IMPLEMENTATIONS.has(file)) {
      for (const match of scan.matchAll(/<button\b/g)) hits['raw-button'].push(lineAt(match.index));
    }
    for (const open of scan.matchAll(/\bstyle=\{\{/g)) {
      let depth = 2, end = open.index + open[0].length;
      while (end < scan.length && depth) {
        if (scan[end] === '{') depth++;
        if (scan[end] === '}') depth--;
        end++;
      }
      for (const match of colours) {
        if (match.index > open.index && match.index < end && !COLOUR_SOURCES.has(file) && !isAllowed(match.index, match[0].toLowerCase())) {
          hits['inline-colour'].push(lineAt(match.index));
        }
      }
    }
  }
  if (!file.endsWith('.css') && !ICON_SOURCES.has(file)) {
    for (const match of scan.matchAll(LUCIDE_NAMED)) {
      if (match[1]) continue; // import type
      for (const part of match[2].split(',')) {
        const name = part.trim().replace(/^type\s+/, '').split(/\s+as\s+/)[0];
        if (!name || part.trim().startsWith('type ')) continue;
        if (AI_MARKS.has(name)) hits['ai-icon'].push(lineAt(match.index));
        else if (ownedIcons.has(name) || RETIRED.has(name)) hits['direct-icon'].push(lineAt(match.index));
      }
    }
    for (const match of scan.matchAll(LUCIDE_NAMESPACE)) hits['direct-icon'].push(lineAt(match.index));
  }
  return hits;
}

function* sourceFiles(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* sourceFiles(full);
    else if (/\.(css|tsx?)$/.test(entry.name)) yield full;
  }
}

export function scanTree(base = root) {
  const context = {
    ownedIcons: readOwnedIcons(fs.readFileSync(path.join(base, 'src/components/ui/icons.ts'), 'utf8')),
    skillHex: readSkillHex(fs.readFileSync(path.join(base, 'src/lib/skill-appearance.ts'), 'utf8')),
  };
  const counts = Object.fromEntries(Object.keys(RULES).map(rule => [rule, {}]));
  const lines = {};
  for (const full of sourceFiles(path.join(base, 'src'))) {
    const file = path.relative(base, full).replaceAll('\\', '/');
    const hits = scanSource(file, fs.readFileSync(full, 'utf8'), context);
    for (const [rule, at] of Object.entries(hits)) {
      if (!at.length) continue;
      counts[rule][file] = at.length;
      (lines[file] ??= {})[rule] = at;
    }
  }
  return { counts, lines };
}

/** Over baseline fails, under baseline is only noted. A missing rule or file counts as zero. */
export function compare(baseline, counts) {
  const violations = [], improved = [];
  for (const rule of Object.keys(RULES)) {
    const allowedCounts = baseline[rule] ?? {};
    const current = counts[rule] ?? {};
    for (const file of new Set([...Object.keys(allowedCounts), ...Object.keys(current)])) {
      const was = allowedCounts[file] ?? 0, now = current[file] ?? 0;
      if (now > was) violations.push({ rule, file, was, now });
      else if (now < was) improved.push({ rule, file, was, now });
    }
  }
  return { violations, improved };
}

/** Lowers only: a count above the baseline keeps the baseline value, a new file stays absent. */
export function lowered(baseline, counts) {
  const next = {};
  for (const rule of Object.keys(RULES)) {
    const entries = Object.entries(baseline[rule] ?? {})
      .map(([file, was]) => [file, Math.min(was, counts[rule]?.[file] ?? 0)])
      .filter(([, n]) => n > 0)
      .sort(([a], [b]) => (a < b ? -1 : 1));
    next[rule] = Object.fromEntries(entries);
  }
  return next;
}

const total = byFile => Object.values(byFile ?? {}).reduce((a, b) => a + b, 0);
const writeBaseline = (file, rules) => fs.writeFileSync(file, `${JSON.stringify(rules, null, 1)}\n`);

function selfTest() {
  const context = { ownedIcons: new Set(['Plus', 'Trash2']), skillHex: new Set(['#497bd0', '#398676']) };
  const fires = (rule, file, source, expected = 1) =>
    assert.equal(scanSource(file, source, context)[rule].length, expected, `${rule}: ${file}: ${source}`);
  const f = 'src/components/Example.tsx', c = 'src/components/Example.module.css';
  let checks = 0;
  const check = (...args) => { fires(...args); checks++; };

  // 1. Colour literals, every spelling, in CSS and TS.
  for (const v of ['#abc', '#abcd', '#aabbcc', '#aabbccdd', 'rgb(1, 2, 3)', 'rgba(1, 2, 3, .5)', 'hsl(1 2% 3%)', 'hsla(1, 2%, 3%, 1)', 'hwb(1 2% 3%)', 'oklch(.5 .1 20)', 'lch(5 1 20)']) {
    check('colour-literal', c, `.a { color: ${v}; }`);
    check('colour-literal', f, `const a = "${v}";`);
  }
  check('colour-literal', c, '/* #abcdef */ .a { color: var(--ink); }', 0);
  check('colour-literal', f, '// #abcdef\nconst a = 1;', 0);
  check('colour-literal', f, 'const url = "https://x.test/#abcdef"; // #fff', 1);
  check('colour-literal', f, 'const entity = /&#160;/;', 0);
  check('colour-literal', f, 'const regex = /#160|x/;', 0);
  check('colour-literal', 'src/styles/tokens.css', ':root { --a: #abc; }', 0);
  check('colour-literal', 'src/styles/materials.css', '.a { color: #abc; }', 0);
  check('colour-literal', 'src/lib/skill-appearance.ts', 'const a = "#abcdef";', 0);
  check('colour-literal', 'src/app/design/word-card/page.tsx', 'const a = "#abcdef";', 0);

  // 1b. The check-green allowlist survives: answer feedback, teaching colours, reading teal.
  check('colour-literal', 'src/app/globals.css', '.practice-grammar-correction { color: #dcefe5; }', 0);
  check('colour-literal', 'src/app/globals.css', '.hero { color: #dcefe5; }', 1);
  check('colour-literal', 'src/components/vocabulary/EssentialsHub.tsx', 'const colorValues: Record<string, string> = { vert: "#39855d", noir: "#272b2a" };', 0);
  check('colour-literal', 'src/components/vocabulary/EssentialsHub.tsx', 'const other = { vert: "#39855d" };', 1);
  check('colour-literal', 'src/app/globals.css', '.skill-reading { color: #398676; }', 0);
  check('colour-literal', 'src/components/Other.module.css', '.skill-reading { color: #398676; }', 1);
  check('inline-colour', 'src/components/quiz/PronunciationLab.tsx', 'const a = <i style={{ color: "#16a34a" }} />;', 1);

  // 2. Tailwind palette classes.
  // Assembled at run time: Tailwind scans this file, and a literal class name here would generate real CSS.
  const tw = (...parts) => parts.join('-');
  check('tailwind-palette', f, `<div className="${tw('bg', 'emerald', '500')}" />`);
  check('tailwind-palette', f, `<div className="${tw('text', 'slate', '700')} hover:${tw('border', 'red', '200')}" />`, 2);
  check('tailwind-palette', f, '<div className="page-title card-grid" />', 0);

  // 3. backdrop-filter, all spellings, only materials.css may use it.
  check('backdrop-filter', c, '.a { backdrop-filter: blur(2px); -webkit-backdrop-filter: blur(2px); }', 2);
  check('backdrop-filter', f, 'const a = { backdropFilter: "blur(2px)", WebkitBackdropFilter: "blur(2px)" };', 2);
  check('backdrop-filter', c, '.a { transition: backdrop-filter 1s; }', 0);
  check('backdrop-filter', 'src/styles/materials.css', '.a { backdrop-filter: blur(2px); }', 0);

  // 4. Raw buttons, except inside the shared implementations.
  check('raw-button', f, 'const a = <button type="button">x</button>;');
  check('raw-button', f, 'const a = <ControlButton>x</ControlButton>;', 0);
  check('raw-button', f, '{/* <button>old</button> */}', 0);
  check('raw-button', 'src/components/ui/ControlButton.tsx', 'return <button />;', 0);
  check('raw-button', 'src/components/ui/SurfaceButton.tsx', 'return <button />;', 0);
  check('raw-button', c, '.a <button {}', 0);

  // 5. Icons: owned names, retired names, namespaces, aliases; type imports are fine.
  check('direct-icon', f, 'import { Plus, Headphones } from "lucide-react";');
  check('direct-icon', f, 'import {\n  Plus as Add,\n  Trash2,\n} from "lucide-react";', 2);
  check('direct-icon', f, 'import { Loader2 } from "lucide-react";');
  check('direct-icon', f, 'import * as Icons from "lucide-react";');
  check('direct-icon', f, 'import { Headphones } from "lucide-react";', 0);
  check('direct-icon', f, 'import type { Plus } from "lucide-react";', 0);
  check('direct-icon', f, 'import { type LucideIcon, Search } from "lucide-react";', 0);
  check('direct-icon', 'src/components/ui/icons.ts', 'import { Plus } from "lucide-react";', 0);
  check('direct-icon', f, 'import { AddIcon } from "@/components/ui/icons";', 0);

  // 5b. Every AI mark, whatever the alias.
  for (const mark of AI_MARKS) check('ai-icon', f, `import { ${mark} } from "lucide-react";`);
  check('ai-icon', f, 'import { Sparkles as Star } from "lucide-react";');
  check('ai-icon', f, 'import { AiIcon } from "@/components/ui/icons";', 0);

  // 6. Colour literal inside an inline style only.
  check('inline-colour', f, 'const a = <div style={{ color: "#abcdef", margin: 2 }} />;');
  check('inline-colour', f, 'const a = <div style={{ color: "var(--ink)" }} data-c="#abcdef" />;', 0);
  check('inline-colour', f, 'const a = <div style={{ color: x ? { a: 1 }.a : "rgba(0,0,0,.2)" }} />;');
  check('inline-colour', c, '.a { color: #abcdef; }', 0);

  // 7. Competence colours outside the source, in any case.
  check('skill-hex', c, '.a { color: #497BD0; }');
  check('skill-hex', f, 'const a = "#398676";');
  check('skill-hex', 'src/styles/tokens.css', ':root { --skill-listening: #497bd0; }', 0);
  check('skill-hex', 'src/lib/skill-appearance.ts', 'const a = "#497bd0";', 0);
  check('skill-hex', c, '.a { color: #497bd1; }', 0);

  // Readers of the design system's own sources.
  assert.deepEqual([...readOwnedIcons('export { Plus as AddIcon, Trash2 as DeleteIcon } from "lucide-react";')], ['Plus', 'Trash2']); checks++;
  assert.deepEqual(readSkillTones('skillTones = { listening: { light: "#0E32A8", dark: "#719dff" } } as const; other = "#484850"'), ['#0e32a8', '#719dff']); checks++;
  assert.ok(readSkillHex('').has('#398676')); checks++;

  // Ratchet: down passes, up fails, a new file starts at zero.
  const base = { 'raw-button': { 'a.tsx': 3 } };
  assert.equal(compare(base, { 'raw-button': { 'a.tsx': 3 } }).violations.length, 0); checks++;
  assert.equal(compare(base, { 'raw-button': { 'a.tsx': 2 } }).violations.length, 0); checks++;
  assert.equal(compare(base, { 'raw-button': { 'a.tsx': 2 } }).improved.length, 1); checks++;
  assert.equal(compare(base, { 'raw-button': { 'a.tsx': 4 } }).violations.length, 1); checks++;
  assert.deepEqual(compare(base, { 'raw-button': { 'a.tsx': 3, 'new.tsx': 1 } }).violations, [{ rule: 'raw-button', file: 'new.tsx', was: 0, now: 1 }]); checks++;
  assert.equal(compare({}, { 'skill-hex': { 'new.css': 1 } }).violations.length, 1); checks++;
  // --update only lowers: rises and new files never enter the baseline, zeros drop out.
  assert.equal(lowered(base, { 'raw-button': { 'a.tsx': 1 } })['raw-button']['a.tsx'], 1); checks++;
  assert.equal(lowered(base, { 'raw-button': { 'a.tsx': 9 } })['raw-button']['a.tsx'], 3); checks++;
  assert.equal(lowered(base, { 'raw-button': { 'a.tsx': 3, 'new.tsx': 5 } })['raw-button']['new.tsx'], undefined); checks++;
  assert.deepEqual(lowered(base, { 'raw-button': {} })['raw-button'], {}); checks++;

  console.log(`Design check self-test: ${checks} assertions passed; all ${Object.keys(RULES).length} rules fire.`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const argv = process.argv.slice(2);
  const baselineFlag = argv.indexOf('--baseline');
  const baselineFile = baselineFlag >= 0 ? path.resolve(argv[baselineFlag + 1]) : defaultBaseline;
  if (argv.includes('--self-test')) {
    selfTest();
  } else if (argv.includes('--init')) {
    if (fs.existsSync(baselineFile)) {
      console.error(`${path.relative(root, baselineFile)} already exists. --init never overwrites it; use --update to lower counts.`);
      process.exitCode = 1;
    } else {
      const { counts } = scanTree();
      writeBaseline(baselineFile, lowered(counts, counts));
      console.log(`Wrote ${path.relative(root, baselineFile)}.`);
    }
  } else {
    if (!fs.existsSync(baselineFile)) {
      console.error(`No baseline at ${path.relative(root, baselineFile)}. Run with --init once.`);
      process.exit(1);
    }
    const baseline = JSON.parse(fs.readFileSync(baselineFile, 'utf8'));
    const { counts, lines } = scanTree();
    const { violations, improved } = compare(baseline, counts);
    if (argv.includes('--update') && improved.length) writeBaseline(baselineFile, lowered(baseline, counts));
    for (const { rule, file, was, now } of violations) {
      const at = lines[file]?.[rule]?.join(', ');
      console.error(`${file}: ${rule} ${now} > ${was} allowed. ${RULES[rule]}. Lines: ${at}`);
    }
    for (const rule of Object.keys(RULES)) {
      console.log(`${rule.padEnd(17)} ${String(total(counts[rule])).padStart(5)} in ${Object.keys(counts[rule]).length} files`);
    }
    if (improved.length) {
      console.log(argv.includes('--update')
        ? `Baseline lowered for ${improved.length} rule/file count(s).`
        : `${improved.length} count(s) below baseline; run with --update to lock them in.`);
    }
    console.log(`Design check: ${violations.length} violation(s).`);
    process.exitCode = violations.length ? 1 : 0;
  }
}
