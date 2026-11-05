import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";

/**
 * Chunk 9.5: learning screens must not show provider names, hardware terms or raw errors.
 * Technical details live in Réglages > Diagnostic (src/components/settings/DiagnosticSettings.tsx).
 */
const LEAK =
  /\b(?:ElevenLabs|Gemini|OpenAI|Anthropic|Codex|OpenRouter|Qwen|Piper|Chatterbox|Whisper|Nemotron|VoiceDesign|CUDA|VRAM|GPU|CPU|TTS|ASR|JSON|HTTP|API)\b|Erreur serveur|Détail technique|TypeError|Cannot read|Claude\b/;

const ROOTS = ["src/components", "src/app"];

/** Where technical wording is the point, or the screen is outside learning. */
const ALLOWED_AREAS = [
  "src/app/api/",
  "src/app/design/",
  "src/app/settings/",
  "src/components/settings/",
  "src/components/AIProviderSettings.tsx",
  "src/components/AccountConnections.tsx",
  "src/components/speaking/SpeechHardwareStatus.tsx", // rendered only in Réglages > Diagnostic
  "src/components/AnalysisPanel.tsx", // transcript tool tied to a Gemini key, no learning screen links to it
];

/**
 * Files rebuilt in a later chunk (PLAN section 7a, VISUAL-AUDIT 7.8) or owned by a parallel chunk.
 * Each one still has leaks today; they are fixed when the screen is rebuilt, and the reason is the contract.
 */
export const SKIPPED: Record<string, string> = {
  "src/components/AIJobBar.tsx": "runtime: 5.6 changes it, display work waits for Q.1; its model line is built from job data, not literals",
  "src/components/speaking/FreeFlowConversation.tsx": "5.6 bug 3 (free conversation), rebuilt in 12.7",
  "src/app/api/speaking/conversation/route.ts": "5.6 bug 3",
  "src/components/speaking/VoiceRecorder.tsx": "rebuilt in 12.8",
  "src/components/speaking/PronunciationLab.tsx": "recorder and pronunciation rebuilt in 12.8",
  "src/components/lesson-creator/LessonCreator.tsx": "rebuilt in 12.1",
  "src/app/listening/page.tsx": "wording: listening landing rebuilt in 12.2; shows the raw source code (e.g. RFI) as a label",
  "src/app/reading/page.tsx": "wording: reading landing rebuilt in 12.2; shows the raw source code in upper case",
  "src/components/reading/ReadingExamPlayer.tsx": "wording: exam player rebuilt in 13; shows a raw error message when saving fails",
  "src/components/exams/CompetencyExamPlayer.tsx": "exam players move to the shell in 13",
  "src/components/writing/WritingAssistance.tsx": "wording: writing editor rebuilt in 12.5; says \"fournisseur IA\"",
  "src/components/study/SentenceLookup.tsx": "wording: rebuilt in 12.4; says \"fournisseur IA\"",
  "src/components/tutor/TutorChatView.tsx": "tutor rebuilt later",
  "src/components/vocabulary/EssentialsHub.tsx": "Essentials rebuilt in 12",
  "src/app/grammar/legacy/page.tsx": "internal parser error, never rendered",
};

function walk(dir: string): string[] {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const full = path.join(dir, entry.name).replaceAll("\\", "/");
    if (entry.isDirectory()) return walk(full);
    return /\.(tsx|ts)$/.test(entry.name) ? [full] : [];
  });
}

/** Text a learner could read: quoted strings with a space, and plain JSX text lines. */
export function visibleText(source: string): string[] {
  const out: string[] = [];
  for (const raw of source.split("\n")) {
    const line = raw.trim();
    if (!line || /^(\/\/|\/\*|\*|import |export type|type )/.test(line)) continue;
    for (const match of line.matchAll(/"([^"\n]*\s[^"\n]*)"|'([^'\n]*\s[^'\n]*)'|`([^`\n]*\s[^`\n]*)`/g))
      out.push(match[1] ?? match[2] ?? match[3]);
    if (!/[=;(){}<>]/.test(line.replace(/&[a-z]+;/g, "")) && /[A-Za-zÀ-ÿ]{3,}\s+[A-Za-zÀ-ÿ]{2,}/.test(line)) out.push(line);
    for (const match of line.matchAll(/>([^<>{}\n]{4,})</g)) out.push(match[1]);
  }
  return out;
}

/** Strings that are code, not wording: API paths, CSS, data identifiers, regular expressions. */
const NOT_COPY = /(?:className|href|fetch|const|let|return|function|typeof)|=>|\/api\/|^\^|\(\?:|\$\{[^}]*\}\s*$/;

test("learning screens show no provider names, hardware terms or raw errors", () => {
  const offenders: string[] = [];
  for (const file of ROOTS.flatMap(walk)) {
    if (ALLOWED_AREAS.some((area) => file.startsWith(area)) || file in SKIPPED) continue;
    for (const text of visibleText(fs.readFileSync(file, "utf8")))
      if (LEAK.test(text) && !NOT_COPY.test(text)) offenders.push(`${file}: ${text.slice(0, 110)}`);
  }
  assert.deepEqual(offenders, [], offenders.join("\n"));
});

test("every skipped file is real, listed with a reason, and still worth skipping", () => {
  const problems: string[] = [];
  for (const [file, reason] of Object.entries(SKIPPED)) {
    if (reason.length < 4) problems.push(`${file}: no reason`);
    if (!fs.existsSync(file)) { problems.push(`${file}: no longer exists, remove it from SKIPPED`); continue; }
    if (/^(?:runtime|wording):/.test(reason)) continue;
    const leaks = visibleText(fs.readFileSync(file, "utf8")).some((t) => LEAK.test(t) && !NOT_COPY.test(t));
    if (!leaks) problems.push(`${file}: no leak left, remove it from SKIPPED so the guard covers it`);
  }
  assert.deepEqual(problems, []);
});

test("technical details are still reachable in Réglages > Diagnostic", () => {
  const tabs = fs.readFileSync("src/components/settings/SettingsTabsView.tsx", "utf8");
  const diagnostic = fs.readFileSync("src/components/settings/DiagnosticSettings.tsx", "utf8");
  assert.match(tabs, /id: "diagnostic"/);
  assert.match(tabs, /<DiagnosticSettings \/>/);
  for (const part of ["SpeechHardwareStatus", "saveAsrSettings", "/api/ai/queue", "readDiagnosticLog"])
    assert.ok(diagnostic.includes(part), `Diagnostic lost ${part}`);
});
