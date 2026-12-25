// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { generate, type GenerateOptions } from "@/lib/ai/client";
import { codexLimits } from "@/lib/ai/codex-limits";
import { classifyGenerationError } from "@/lib/ai/telemetry";
import { dataPath } from "@/lib/runtime-paths";
import { CAP_RANGE, KEEP_RANGE, RECOMMENDED, pickWriter, recentUses, type ScriptArea, type ScriptSettings, type WriterReason, type WriterState } from "@/lib/spoken-script/choice";
import { writeFileAtomic } from "./atomic-file";

const file = () => dataPath("script-writer.json");
const writer = z.enum(["astra", "luna"]);
export const scriptSettingsSchema = z.object({
  plan: writer,
  grammar: writer,
  listening: writer,
  speaking: writer,
  reading: writer,
  writing: writer,
  cap: z.number().int().min(CAP_RANGE.min).max(CAP_RANGE.max),
  keep: z.number().int().min(KEEP_RANGE.min).max(KEEP_RANGE.max),
});
const storedSchema = z.object({
  settings: z.object({ plan: writer.catch(RECOMMENDED.plan), grammar: writer.catch(RECOMMENDED.grammar), listening: writer.catch(RECOMMENDED.listening), speaking: writer.catch(RECOMMENDED.speaking), reading: writer.catch(RECOMMENDED.reading), writing: writer.catch(RECOMMENDED.writing), cap: scriptSettingsSchema.shape.cap.catch(RECOMMENDED.cap), keep: scriptSettingsSchema.shape.keep.catch(RECOMMENDED.keep) }).catch({ ...RECOMMENDED }),
  told: z.boolean().catch(false),
  uses: z.array(z.string()).catch([]),
  last: z.object({ reason: z.enum(["cap", "allowance", "refused"]), at: z.string() }).nullable().catch(null),
});
type Stored = z.infer<typeof storedSchema>;
const blank = (): Stored => ({ settings: { ...RECOMMENDED }, told: false, uses: [], last: null });

async function read(): Promise<Stored> {
  try { return storedSchema.parse(JSON.parse(await readFile(file(), "utf8"))); } catch { return blank(); }
}
// One change at a time, so two scripts made together are both counted.
let turn: Promise<unknown> = Promise.resolve();
function change(update: (now: Stored) => Partial<Stored>): Promise<Stored> {
  const next = turn.then(async () => { const now = await read(), saved = { ...now, ...update(now) }; await writeFileAtomic(file(), JSON.stringify(saved)); return saved; });
  turn = next.catch(() => {});
  return next;
}
const view = ({ settings, told, uses, last }: Stored): WriterState => ({ settings, told, used: recentUses(uses, Date.now()).length, last });

export const writerState = async () => view(await read());
/** A choice, in Réglages or in the first message: either way it has been told. */
export const changeScriptSettings = async (next: Partial<ScriptSettings>) => view(await change((now) => ({ settings: { ...now.settings, ...next }, told: true, last: null })));

/**
 * One script. Astra writes it unless the learner chose Luna, the week's cap is reached or little of the
 * Codex allowance is left; and if Astra can't, for whatever reason, Luna does. It never fails for being Astra.
 * `only`: for what is written once and kept, a grammar lesson. Written by Luna on 25 December 2026 because the week's
 * cap was reached, one taught a false rule: better no lesson, and why. `counted: false`: a second part of the same work.
 */
const UNWRITTEN: Record<Exclude<WriterReason, "chosen">, string> = {
  cap: "Astra a atteint votre limite de la semaine, et une leçon s’écrit une seule fois : elle n’a pas été confiée à Luna. Augmentez la limite, ou choisissez Luna, dans Réglages › Dialogues et textes.",
  allowance: "Votre limite Codex de la semaine a atteint la part que vous gardez : la leçon attend qu’elle se renouvelle. Vous pouvez changer cette part, ou choisir Luna, dans Réglages › Dialogues et textes.",
  refused: "Astra n’a pas répondu. Réessayez dans un moment, ou choisissez Luna pour les leçons dans Réglages › Dialogues et textes.",
};
export async function writeScript(area: ScriptArea, prompt: string, { only = false, counted = true, ...options }: Omit<GenerateOptions, "feature" | "task"> & { only?: boolean; counted?: boolean }): Promise<string> {
  const luna = () => generate("codex-cli", prompt, { ...options, feature: "spoken-script", task: "atelier-writing" });
  const state = await read();
  const { writer, reason } = pickWriter(area, state.settings, state.uses, state.settings[area] === "astra" && state.settings.keep ? ((await codexLimits())?.weekLeft ?? null) : null, Date.now());
  const note = (why: WriterReason) => why === "chosen" ? null : { reason: why, at: new Date().toISOString() };
  if (writer === "luna") {
    if (reason !== "chosen") {
      if (only) throw new Error(UNWRITTEN[reason]);
      await change(() => ({ last: note(reason) }));
    }
    return luna();
  }
  if (counted) await change((now) => ({ uses: [...recentUses(now.uses, Date.now()), new Date().toISOString()] }));
  try {
    const reply = await generate("codex-cli", prompt, { ...options, feature: "spoken-script", task: "spoken-script" });
    await change(() => ({ last: null }));
    return reply;
  } catch (error) {
    if (classifyGenerationError(error) === "cancelled" || options.signal?.aborted) throw error;
    if (only) throw new Error(UNWRITTEN.refused, { cause: error });
    await change(() => ({ last: note("refused") }));
    return luna();
  }
}
