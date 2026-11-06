// Chunk T.3a live run. Started by scripts/live-eval-tutor.mjs, which prepares the database copy.
// Each message runs with and without the study snapshot, so the snapshot's cost can be read off.
import { writeFileSync } from "node:fs";
import path from "node:path";
import { isolatedTestEnvironment } from "./test-environment.mjs";

isolatedTestEnvironment();
if (process.env.FRENCHPREP_LIVE_EVAL !== "1") throw new Error("FRENCHPREP_LIVE_EVAL=1 is required.");
const args = process.argv.slice(2);
const option = (name: string) => (args.includes(name) ? args[args.indexOf(name) + 1] : undefined);
const parallel = Number(option("--parallel") ?? 3);
const only = option("--only")?.split(",");
const out = process.env.FRENCHPREP_EVAL_OUT!;

const [{ runTutorTurn }, { generate }, { readTutorSnapshot }, { SNAPSHOT_KEYS }] = await Promise.all([
  import("../src/lib/server/tutor-turn"),
  import("../src/lib/ai/client"),
  import("../src/lib/server/tutor-snapshot"),
  import("../src/lib/tutor/context"),
]);

/**
 * `--cancel`: the real route, the real job wrapper and a real call. One turn runs to its end, then one
 * is stopped through the same request the chat's Annuler sends.
 */
if (args.includes("--cancel")) {
  const [{ POST }, { POST: cancel }, { db }] = await Promise.all([
    import("../src/app/api/tutor/route"),
    import("../src/app/api/tutor/cancel/route"),
    import("../src/lib/db"),
  ]);
  const post = (turnId: string, text: string) =>
    POST(
      new Request("http://127.0.0.1:3000/api/tutor", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ version: 2, provider: "codex-cli", form: "full", level: "B2", turnId, text }),
      }),
    );
  const stop = (turnId: string) =>
    cancel(new Request("http://x/api/tutor/cancel", { method: "POST", body: JSON.stringify({ turnId }) }));
  const log = (label: string, value: unknown) => console.log(label, JSON.stringify(value));

  const fullStart = Date.now();
  const full = await post("live-full-turn", "Bonjour ! Comment dit-on « deadline » en français ?");
  const fullBody = await full.json();
  log("full turn", { status: full.status, ms: Date.now() - fullStart, parts: fullBody.tutor?.parts, stats: fullBody.stats });
  log("messages after the full turn", await db.tutorMessage.count());

  const started = Date.now();
  const waiting = post("live-cancel-turn", "Expliquez-moi en détail tous les emplois du subjonctif, avec dix exemples.");
  const ended = waiting.then(async (response) => ({ status: response.status, body: await response.json(), ms: Date.now() - started }));
  await new Promise((resolve) => setTimeout(resolve, 2500));
  const stoppedAt = Date.now();
  const stopped = await (await stop("live-cancel-turn")).json();
  const answer = await ended;
  log("stop", { stopped, askedAfterMs: stoppedAt - started, requestEndedMsAfterStop: Date.now() - stoppedAt, answer });
  const job = await db.generationJob.findFirst({ where: { telemetryJson: { contains: "live-cancel-turn" } } });
  log("job", { status: job?.status, telemetry: Object.keys(JSON.parse(job?.telemetryJson ?? "{}")) });
  await new Promise((resolve) => setTimeout(resolve, 20_000));
  log("messages 20 s later", await db.tutorMessage.count());
  process.exit(0);
}

const lesson = {
  kind: "selection",
  title: "Phrase : Bien que la réforme séduise…",
  text: "Bien que la réforme séduise de nombreux salariés, les économistes restent partagés.",
  href: "/study/demo",
} as const;
const quizMiss = {
  kind: "quiz-question",
  title: "Question du quiz sur le subjonctif",
  text: "Il faut que tu ___ à l'heure.",
  learnerAnswer: "es",
  rightAnswer: "sois",
} as const;

type Case = {
  id: string;
  expect: string;
  text: string;
  form?: "full" | "mini";
  context?: typeof lesson | typeof quizMiss;
  level?: "A2" | "B1" | "B2" | "C1";
  /** A second message in the same conversation, to see the history at work. */
  then?: string;
};
const cases: Case[] = [
  { id: "faute-subjonctif", expect: "correction", text: "Bien que j'ai beaucoup de travail, je vais sortir ce soir avec des amis." },
  { id: "fautes-passe", expect: "correction", text: "Hier je suis allé au marché et j'ai acheter des pomme pour ma mère.", level: "A2" },
  { id: "sans-faute", expect: "aucune correction", text: "Je voudrais comprendre la différence entre pourtant et cependant." },
  { id: "bonjour", expect: "court, aucune correction", text: "Bonjour !" },
  { id: "suite", expect: "suit la conversation", text: "Quoique et bien que, c'est pareil ?", then: "Et je peux dire « quoique » à l'oral ?" },
  { id: "aujourdhui", expect: "utilise le plan si présent", text: "Qu'est-ce que je devrais travailler aujourd'hui ?" },
  { id: "mes-erreurs", expect: "utilise les erreurs si présentes", text: "On peut reprendre mes dernières erreurs de quiz ?" },
  { id: "english-story", expect: "montre en français puis répond", text: "I went to the doctor yesterday and I was really nervous." },
  { id: "quiz-2", expect: "quiz à choix, clé juste", text: "Testez-moi sur le passé composé avec être ou avoir, deux questions.", level: "B1" },
  { id: "anglais", expect: "en français, message traduit", text: "How do I say that I'm looking forward to the weekend?" },
  { id: "mot", expect: "carte de mot", text: "Que veut dire le mot « néanmoins » et comment l'utiliser ?" },
  { id: "regle", expect: "règle et piège", text: "Quand est-ce qu'on utilise le subjonctif après « après que » ?", level: "C1" },
  { id: "quiz", expect: "quiz à choix", text: "Vous pouvez me faire un petit quiz sur « bien que » et « même si » ?" },
  { id: "exercice", expect: "exercice ou boutons", text: "Je veux m'entraîner davantage sur les connecteurs. Vous me proposez quoi ?" },
  { id: "note", expect: "bouton note", text: "Donnez-moi une phrase type pour conclure une lettre formelle, je veux la garder." },
  { id: "mini-phrase", expect: "court, sur la phrase", text: "Pourquoi « séduise » ici ?", form: "mini", context: lesson },
  { id: "mini-quiz", expect: "court, sur la question", text: "Pourquoi ma réponse est fausse ?", form: "mini", context: quizMiss, level: "B1" },
];
const chosen = cases.filter((item) => !only || only.includes(item.id));

type Row = {
  id: string;
  snapshot: boolean;
  expect: string;
  ok: boolean;
  promptChars?: number;
  calls?: number;
  ms: number;
  dropped?: number;
  plainFallback?: boolean;
  kinds?: string[];
  parts?: unknown;
  error?: string;
};
const jobs = chosen.flatMap((item) => [
  { item, snapshot: true },
  { item, snapshot: false },
]);
const rows: Row[] = [];
let next = 0;
async function worker() {
  while (next < jobs.length) {
    const { item, snapshot } = jobs[next++];
    const started = Date.now();
    try {
      const send = (text: string, turn: string, conversationId?: string) =>
        runTutorTurn(
          {
            provider: "codex-cli",
            version: 2,
            form: item.form ?? "full",
            level: item.level ?? "B2",
            frenchOnly: true,
            turnId: `live-${item.id}-${turn}-${snapshot ? "with" : "without"}`,
            text,
            conversationId,
            context: item.context,
            exclude: snapshot ? [] : [...SNAPSHOT_KEYS],
          },
          (prompt, input) =>
            generate(input.provider, prompt, {
              feature: input.form === "mini" ? "mini-tutor" : "tutor",
              json: true,
              task: "tutor",
            }),
        );
      const first = await send(item.text, "1");
      if (item.then)
        rows.push({
          id: `${item.id}-1`,
          snapshot,
          expect: "premier message",
          ok: true,
          promptChars: first.stats?.promptChars,
          calls: first.stats?.calls,
          ms: first.stats?.ms ?? 0,
          dropped: first.stats?.droppedParts,
          plainFallback: first.stats?.plainFallback,
          kinds: first.tutor.parts.map((part) => part.kind),
          parts: first.tutor.parts,
        });
      const reply = item.then ? await send(item.then, "2", first.conversationId) : first;
      rows.push({
        id: item.id,
        snapshot,
        expect: item.expect,
        ok: true,
        promptChars: reply.stats?.promptChars,
        calls: reply.stats?.calls,
        ms: reply.stats?.ms ?? Date.now() - started,
        dropped: reply.stats?.droppedParts,
        plainFallback: reply.stats?.plainFallback,
        kinds: reply.tutor.parts.map((part) => part.kind),
        parts: reply.tutor.parts,
      });
    } catch (error) {
      rows.push({ id: item.id, snapshot, expect: item.expect, ok: false, ms: Date.now() - started, error: String(error).slice(0, 300) });
    }
    const row = rows.at(-1)!;
    console.log(`${row.id} ${snapshot ? "+snapshot" : "bare"}: ${row.ok ? `${row.calls} call(s), ${row.ms} ms, ${row.promptChars} chars, ${row.kinds?.join(",")}` : row.error}`);
  }
}
const snapshotStarted = Date.now();
const sections = await readTutorSnapshot();
const snapshotMs = Date.now() - snapshotStarted;
await Promise.all(Array.from({ length: parallel }, worker));

const median = (values: number[]) => [...values].sort((a, b) => a - b)[Math.floor(values.length / 2)] ?? 0;
const group = (snapshot: boolean) => {
  const list = rows.filter((row) => row.snapshot === snapshot);
  const good = list.filter((row) => row.ok);
  return {
    replies: list.length,
    failed: list.length - good.length,
    validFirstTry: good.filter((row) => row.calls === 1 && !row.plainFallback).length,
    calls: good.reduce((sum, row) => sum + (row.calls ?? 0), 0),
    droppedParts: good.reduce((sum, row) => sum + (row.dropped ?? 0), 0),
    plainFallback: good.filter((row) => row.plainFallback).length,
    medianMs: median(good.map((row) => row.ms)),
    slowestMs: Math.max(0, ...good.map((row) => row.ms)),
    medianPromptChars: median(good.map((row) => row.promptChars ?? 0)),
  };
};
const summary = {
  snapshotMs,
  snapshotChars: sections.reduce((sum, section) => sum + section.text.length, 0),
  sections: sections.map(({ key, label, text }) => ({ key, label, chars: text.length })),
  withSnapshot: group(true),
  withoutSnapshot: group(false),
};
rows.sort((a, b) => a.id.localeCompare(b.id) || Number(b.snapshot) - Number(a.snapshot));
writeFileSync(path.join(out, "replies.json"), JSON.stringify({ summary, sectionsText: sections.map((s) => s.text), rows }, null, 1));
console.log(JSON.stringify(summary, null, 1));
process.exit(0);
