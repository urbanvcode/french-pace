import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const named = { green: '#008000', lime: '#00ff00', limegreen: '#32cd32', darkgreen: '#006400', forestgreen: '#228b22', seagreen: '#2e8b57', mediumseagreen: '#3cb371', lightgreen: '#90ee90', palegreen: '#98fb98', springgreen: '#00ff7f', mediumspringgreen: '#00fa9a', yellowgreen: '#9acd32', olivedrab: '#6b8e23', olive: '#808000', darkolivegreen: '#556b2f', darkseagreen: '#8fbc8f', honeydew: '#f0fff0', mintcream: '#f5fffa', teal: '#008080' };
Object.assign(named, { aquamarine: '#7fffd4', mediumaquamarine: '#66cdaa', turquoise: '#40e0d0', mediumturquoise: '#48d1cc', paleturquoise: '#afeeee', darkturquoise: '#00ced1', lightseagreen: '#20b2aa', darkcyan: '#008b8b', cyan: '#00ffff', aqua: '#00ffff', lightcyan: '#e0ffff' });
const colorPattern = new RegExp(`#[\\da-f]{8}\\b|#[\\da-f]{6}\\b|#[\\da-f]{4}\\b|#[\\da-f]{3}\\b|var\\(--skill-reading\\)|skillColors\\.reading|\\b(?:rgba?|hsla?|hwb|oklch|lch|color)\\([^)]*\\)|\\b(?:${Object.keys(named).join('|')})\\b`, 'gi');

export function greenHue(color) {
  const value = (['var(--skill-reading)', 'skillColors.reading'].includes(color) ? '#398676' : named[color.toLowerCase()] || color).toLowerCase();
  let hue, chroma = 1;
  if (value.startsWith('#') || value.startsWith('rgb') || value.startsWith('color(srgb ')) {
    let rgb;
    if (value.startsWith('#')) {
      let hex = value.slice(1);
      if (hex.length <= 4) hex = [...hex].map(c => c + c).join('');
      rgb = [0, 2, 4].map(i => parseInt(hex.slice(i, i + 2), 16) / 255);
    } else {
      const parts = value.match(/[\d.]+%?/g) || [];
      rgb = parts.slice(0, 3).map(n => parseFloat(n) / (n.endsWith('%') ? 100 : value.startsWith('color(') ? 1 : 255));
    }
    const [r, g, b] = rgb;
    const max = Math.max(...rgb), min = Math.min(...rgb), delta = max - min;
    if (delta < 1e-9) return false; // No saturation/lightness floor: catch #fbfcfb and dark tints.
    hue = (max === r ? (g - b) / delta : max === g ? (b - r) / delta + 2 : (r - g) / delta + 4) * 60;
    if (hue < 0) hue += 360;
  } else {
    const parts = value.match(/-?[\d.]+(?:deg|grad|rad|turn|%)?/g) || [];
    if (/^(?:hsl|hwb)/.test(value)) {
      hue = parseFloat(parts[0]);
      if (parts[0]?.endsWith('turn')) hue *= 360;
      else if (parts[0]?.endsWith('grad')) hue *= 0.9;
      else if (parts[0]?.endsWith('rad')) hue *= 180 / Math.PI;
      chroma = value.startsWith('hwb') ? 100 - parseFloat(parts[1]) - parseFloat(parts[2]) : parseFloat(parts[1]);
    } else {
      hue = parseFloat(parts[2]);
      chroma = parseFloat(parts[1]);
    }
  }
  hue = ((hue % 360) + 360) % 360;
  // Yellow-green through teal. Reading #398676 is the sole skill exception.
  return chroma > 0 && hue >= 65 && hue <= 185;
}

// Each exception is tied to its semantic owner; never allow a green literal globally.
const feedback = new Map([
  // The one source of the correct-answer state tokens (Chunk 9.1a); values reused from below.
  ['src/styles/tokens.css|:root', ['#24815c', '#dcefe5', '#176547']],
  ['src/styles/tokens.css|html[data-theme="dark"]', ['#70cea5', '#214a39', '#b7efd0']],
  // Existing correct-answer tokens and icons, not a palette for new UI (Chunk 9.1).
  ['src/components/PracticeRunner.module.css|.quiz[data-kind="grammar"]', ['#24815c']],
  ['src/components/PracticeRunner.module.css|:global(html[data-theme="dark"]) .quiz[data-kind="grammar"]', ['#70cea5']],
  ['src/components/quiz/QuizPlayer.tsx|<CheckCircle2 size={24} color="#16a34a" />', ['#16a34a']],
  ['src/components/grammar-lab/StudioExercises.module.css|.writingChange > strong', ['#358b73']],
  ['src/components/tutor/TutorChatView.tsx|<CheckCircle2 size={15} color="#059669" />', ['#059669']],
  // Exam selected answers and correctness markers. Navigation and correction toggles are decoration.
  ['src/components/exams/ExamWorkspace.module.css|.selected > b', ['#196b53']],
  ['src/components/exams/ExamWorkspace.module.css|:global(html[data-theme="dark"] main .page) .correctNumber', ['#294b3c', '#b3e9cf', '#568e73']],
  ['src/components/exams/ExamWorkspace.module.css|:global(html[data-theme="dark"] main .page) .selected', ['#294339']],
  ['src/components/exams/ExamWorkspace.module.css|:global(html[data-theme="dark"] main .page) .selected > b', ['#196b53', '#6cb499']],
  ['src/components/exams/ExamWorkspace.module.css|:global(html[data-theme="dark"] main .page) .correctOption', ['#233b31', '#568e73']],
  ['src/components/reading/ReadingExamPlayer.module.css|:global(html[data-theme="dark"] main .page) .mapButton.mapCorrect', ['#294b3c', '#233b31', '#b3e9cf', '#568e73']],
  // Tutor and grammar answer status, answer diffs and attempted/correct question maps.
  ['src/app/globals.css|.tutor-quiz-option-btn.selected', ['rgba(16, 185, 129, 0.2)']],
  ['src/app/globals.css|.tutor-quiz-eval-status-tag.correct', ['#dcfce7']],
  ['src/app/globals.css|html[data-theme="dark"] .analysis-result.success', ['#20372c', '#375b48']],
  ['src/app/globals.css|html[data-theme="dark"] .analysis-result.success .analysis-result-text h4, html[data-theme="dark"] .analysis-result.success .analysis-result-info > svg', ['#91d8b2']],
  ['src/app/globals.css|html[data-theme="dark"] .analysis-tab-btn.is-correct:not(.active)', ['#20372c', '#a4e1be', '#426b53']],
  ['src/app/globals.css|html[data-theme="dark"] .lesson-quiz .revision-answer-option.correct', ['#20372c', '#426b53']],
  ['src/app/globals.css|html[data-theme="dark"] .revision-answer-option.selected:not(.wrong) > span', ['#196b53', '#6cb499']],
  ['src/app/globals.css|html[data-theme="dark"] .lesson-quiz .revision-question-map button.attempted', ['#293b33', '#b4dfc3', '#557565']],
  ['src/app/globals.css|html[data-theme="dark"] .lesson-quiz .revision-question-map button.correct', ['#203a2c', '#a8e5bd', '#57936d']],
  ['src/app/globals.css|.practice-inline-answer.correct', ['#398575']],
  ['src/app/globals.css|.practice-inline-answer.corrected', ['#398575']],
  ['src/app/globals.css|.practice-grammar-correction', ['#dcefe5', '#176547']],
  ['src/app/globals.css|html[data-theme="dark"] .practice-grammar-correction', ['#214a39', '#b7efd0']],
  // Pronunciation grades and per-word correctness, with the original score thresholds.
  ['src/components/speaking/PronunciationLab.tsx|background: result.score >= 80 ? "#f0fdf4" : result.score >= 60 ? "#fffbeb" : "#fef2f2",', ['#f0fdf4']],
  ['src/components/speaking/PronunciationLab.tsx|border: `1px solid ${result.score >= 80 ? "#16a34a" : result.score >= 60 ? "#eab308" : "#dc2626"}`,', ['#16a34a']],
  ['src/components/speaking/PronunciationLab.tsx|color: result.score >= 80 ? "#16a34a" : result.score >= 60 ? "#ca8a04" : "#dc2626",', ['#16a34a']],
  ['src/components/speaking/PronunciationLab.tsx|? "1px solid #86efac"', ['#86efac']],
  ['src/components/speaking/PronunciationLab.tsx|? "#dcfce7"', ['#dcfce7']],
  ['src/components/speaking/PronunciationLab.tsx|? "#15803d"', ['#15803d']],
  ['src/components/speaking/PronunciationLab.tsx|<i style={{ width: 10, height: 10, borderRadius: 2, background: "#dcfce7", display: "inline-block" }} /> Correct ({result.wordsCorrect})', ['#dcfce7']],
]);

export function allowed({ file, context, color }) {
  const value = color.toLowerCase();
  // Semantic teaching samples, explicitly approved for this map only.
  const teaching = { vert: '#39855d', noir: '#272b2a', gris: '#9aa3a1', turquoise: '#37a9a0', olive: '#708238', jade: '#00a86b', cyan: '#00ffff' };
  if (file === 'src/components/vocabulary/EssentialsHub.tsx' && context.startsWith('const colorValues: Record<string, string> = {') &&
    Object.entries(teaching).some(([word, hex]) => value === hex && context.includes(`${word}: "${hex}"`))) return 'teaching colour word';
  if (file === 'src/lib/skill-appearance.ts' && /reading:/.test(context) && value === '#398676') return 'reading identity';
  if (file === 'src/styles/tokens.css' && context === ':root' && value === '#398676') return 'reading identity';
  if (file === 'src/app/globals.css' && ['.skill-reading', '.pl-skills > div:has(progress[aria-label*="Lecture"])'].includes(context) && value === '#398676') return 'reading identity';
  if (value === 'skillcolors.reading' && (
    (file === 'src/components/Navbar.tsx' && context === '"/reading": skillColors.reading,') ||
    (file === 'src/components/settings/DataControls.tsx' && context === 'reading: { icon: BookOpen, color: skillColors.reading },') ||
    (file === 'src/components/search/appearance.ts' && context === 'reading: { icon: BookOpen, color: skillColors.reading },') ||
    (file === 'src/components/schedule/PlannerPrimitives.tsx' && context === 'reading: { label: "Lecture", icon: BookOpen, color: skillColors.reading },')
  )) return 'reading identity';
  const key = `${file}|${context}`;
  if (feedback.get(key)?.includes(value)) return 'existing answer feedback';
  return false;
}

function* files(dir) {
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) yield* files(full);
    else if (/\.(css|[cm]?[jt]sx?|svg|json)$/.test(entry.name)) yield full;
  }
}

/** The selector (CSS) or source line (TS) that keys the allowlist; also used by check-design.mjs. */
export function contextAt(file, source, scan, index) {
  if (file.endsWith('.css')) {
    const open = scan.lastIndexOf('{', index);
    const start = Math.max(scan.lastIndexOf('}', open - 1), scan.lastIndexOf('{', open - 1)) + 1;
    return scan.slice(start, open).trim().replace(/\s+/g, ' ');
  }
  return source.slice(source.lastIndexOf('\n', index) + 1, source.indexOf('\n', index) < 0 ? source.length : source.indexOf('\n', index)).trim();
}

export function inventory() {
  const found = [];
  for (const full of [...files(path.join(root, 'src')), ...files(path.join(root, 'public'))]) {
    const file = path.relative(root, full).replaceAll('\\', '/');
    const source = fs.readFileSync(full, 'utf8');
    // Mask comments without shifting offsets or line numbers.
    const scan = source.replace(/\/\*[\s\S]*?\*\//g, s => s.replace(/[^\n]/g, ' '));
    for (const match of scan.matchAll(colorPattern)) {
      const color = match[0];
      if (!file.endsWith('.css') && scan[match.index + color.length] === '|') continue; // HTML-entity regex, e.g. #160|.
      // Named colours only count as CSS values or quoted JS colour values,
      // not identifiers such as --green, data-accent="green" or prose.
      if (/^[a-z]+$/i.test(color)) {
        const prefix = scan.slice(Math.max(0, match.index - 30), match.index);
        const suffix = scan.slice(match.index + color.length, match.index + color.length + 2);
        if (!/^[\s;})"']/.test(suffix)) continue;
        if (file.endsWith('.css')) {
          if (!/[:\s]$/.test(prefix)) continue;
        } else if (!/(?:color|fill|stroke|background)\s*[:=]\s*["']$/i.test(prefix)) continue;
      }
      if (!greenHue(color)) continue;
      const index = match.index;
      const context = contextAt(file, source, scan, index);
      const item = { file, line: source.slice(0, index).split('\n').length, index, color, context };
      item.allowed = allowed(item);
      found.push(item);
    }
  }
  return found;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  if (process.argv.includes('--self-test')) {
    for (const color of ['#f7faf8', '#fbfcfb', '#121a16', '#0c1511', '#294b3c', '#1608', 'rgb(251 252 251)', 'rgba(1, 20, 8, 0.02)', 'hsl(145 1% 99%)', 'hsl(145 1% 2%)', 'hsl(.4turn 1% 2%)', 'hwb(140 98% 1%)', 'oklch(0.98 0.001 145)', 'lch(2 0.01 145)', 'color(srgb 0.1 0.2 0.15)', 'mintcream', 'mediumaquamarine']) assert.equal(greenHue(color), true, color);
    for (const color of ['#fff', '#121212', '#484850', '#bd607f', '#bc793c', 'hsl(140 0% 99%)']) assert.equal(greenHue(color), false, color);
    assert.equal(allowed({ file: 'src/lib/skill-appearance.ts', context: 'reading: "#398676",', color: '#398676' }), 'reading identity');
    assert.equal(allowed({ file: 'src/lib/skill-appearance.ts', context: 'return "#398676";', color: '#398676' }), false);
    assert.equal(allowed({ file: 'src/app/globals.css', context: '.practice-grammar-correction', color: '#dcefe5' }), 'existing answer feedback');
    assert.equal(allowed({ file: 'src/app/globals.css', context: '.hero', color: '#dcefe5' }), false);
    console.log('Green audit self-test: 27 hue/allowlist assertions passed.');
    process.exit(0);
  }
  const found = inventory();
  const violations = found.filter(x => !x.allowed);
  if (process.argv.includes('--inventory')) {
    console.log(JSON.stringify(found, null, 2));
  } else {
    for (const item of violations) console.error(`${item.file}:${item.line} ${item.color} — ${item.context}`);
    console.log(`Green audit: ${violations.length} violation(s); ${found.length - violations.length} reading/answer-feedback/teaching occurrence(s) preserved.`);
    process.exitCode = violations.length ? 1 : 0;
  }
}
