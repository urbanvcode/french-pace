// The part of probe-punctuation.mjs that runs.
import { readFileSync, writeFileSync } from "node:fs";
import { askModel, foldLetters, punctuationPrompt, readPunctuation, windowsOf } from "../src/lib/ingestion/punctuate";

const [input, output] = process.argv.slice(2);
const segments = (JSON.parse(readFileSync(input, "utf8")) as { segmentList: { text: string; startTimeMs: number; endTimeMs: number }[] }).segmentList;
const ask = askModel("codex-cli");
const out: unknown[] = [];
// Like the lesson build: every window at the same time.
await Promise.all(windowsOf(segments).map(async (window, index) => {
  const text = window.map((s) => s.text).join(" ");
  const startedAt = Date.now();
  const reply = await ask(punctuationPrompt(text));
  const ms = Date.now() - startedAt;
  const read = readPunctuation(window, reply);
  let diff = "";
  if (!read) {
    let sentences: string[] = [];
    try {
      sentences = (JSON.parse(reply.replace(/^```(?:json)?\s*|\s*```$/g, "")) as { sentences: string[] }).sentences;
    } catch {
      diff = "reply is not JSON";
    }
    const a = foldLetters(text);
    const b = foldLetters(sentences.join(" "));
    let i = 0;
    while (i < a.length && a[i] === b[i]) i += 1;
    diff ||= `first difference at letter ${i} of ${a.length}/${b.length}: source «${a.slice(Math.max(0, i - 40), i + 40)}» reply «${b.slice(Math.max(0, i - 40), i + 40)}»`;
  }
  console.log(`window ${index}: ${text.length} chars, ${ms} ms, reply ${reply.length} chars ending «${reply.slice(-60)}», ${read ? `ok, ${read.length} sentences` : `REFUSED ${diff}`}`);
  out.push({ index, chars: text.length, ms, ok: !!read, diff, reply });
}));
writeFileSync(output, JSON.stringify(out, null, 1));
process.exit(0);
