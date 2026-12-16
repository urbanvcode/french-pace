// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import postcss from 'postcss';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const git = args => execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 16 * 1024 * 1024 });
const normalize = s => s.replace(/\s+/g, ' ').trim();
const files = git(['diff', '--name-only', 'HEAD', '--', 'src']).trim().split('\n').filter(Boolean);
const problems = [];
let cssCount = 0, ruleCount = 0, declarationCount = 0;

function stripColourFunctions(value) {
  // Preserve geometry around colour functions (shadow offsets, border widths, etc.).
  const pattern = /\b(?:rgba?|hsla?|hwb|oklch|lch|color-mix|color)\(/g;
  let out = '', start = 0;
  for (let match; (match = pattern.exec(value));) {
    let end = pattern.lastIndex, depth = 1;
    while (end < value.length && depth) {
      if (value[end] === '(') depth++;
      if (value[end] === ')') depth--;
      end++;
    }
    out += value.slice(start, match.index) + 'COLOUR';
    start = end;
    pattern.lastIndex = end;
  }
  return (out + value.slice(start)).replace(/#[\da-f]{3,8}\b/gi, 'COLOUR').replace(/var\(--(?:skill-reading|muted)\)/g, 'COLOUR');
}

function comparableValue(decl) {
  // Gradients may become solid paint; all other declarations retain their geometry.
  if (/^(?:color|background(?:-color|-image)?|scrollbar-color|--v-aqua)$/.test(decl.prop)) return 'PAINT';
  return normalize(stripColourFunctions(decl.value));
}

function cssShape(source, file) {
  const nodes = [];
  const ast = postcss.parse(source, { from: file });
  ast.walk(node => {
    if (node.type === 'comment') return;
    if (node.type === 'decl') nodes.push(['decl', node.prop, comparableValue(node), !!node.important]);
    else if (node.type === 'rule') nodes.push(['rule', normalize(node.selector)]);
    else if (node.type === 'atrule') nodes.push(['at', node.name, normalize(node.params)]);
  });
  return nodes;
}

for (const file of files) {
  const before = git(['show', `HEAD:${file}`]);
  const after = fs.readFileSync(path.join(root, file), 'utf8');
  if (file.endsWith('.css')) {
    cssCount++;
    const a = cssShape(before, file), b = cssShape(after, file);
    ruleCount += a.filter(x => x[0] === 'rule').length;
    declarationCount += a.filter(x => x[0] === 'decl').length;
    if (JSON.stringify(a) !== JSON.stringify(b)) {
      const i = a.findIndex((x, i) => JSON.stringify(x) !== JSON.stringify(b[i]));
      problems.push(`${file}: structural/non-colour difference at node ${i}: ${JSON.stringify(a[i])} -> ${JSON.stringify(b[i])}`);
    }
  }
}
for (const problem of problems) console.error(problem);
console.log(`Colour-only guard: ${problems.length} problem(s); ${cssCount} CSS files (${ruleCount} rules, ${declarationCount} declarations) checked against HEAD; whitespace normalized.`);
process.exitCode = problems.length ? 1 : 0;
