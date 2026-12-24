// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFile } from "node:fs/promises";
import { z } from "zod";
import { generate, type GenerateOptions } from "@/lib/ai/client";
import { codexLimits } from "@/lib/ai/codex-limits";
import { classifyGenerationError } from "@/lib/ai/telemetry";
import { dataPath } from "@/lib/runtime-paths";
import { DEFAULT_WRITER, WEEKLY_ASTRA, pickWriter, recentUses, type ScriptWriter, type WriterReason, type WriterState } from "@/lib/spoken-script/choice";
import { writeFileAtomic } from "./atomic-file";

const file = () => dataPath("script-writer.json");
const storedSchema = z.object({
  writer: z.enum(["astra", "luna"]).catch(DEFAULT_WRITER),
  told: z.boolean().catch(false),
  uses: z.array(z.string()).catch([]),
  last: z.object({ reason: z.enum(["cap", "allowance", "refused"]), at: z.string() }).nullable().catch(null),
});
type Stored = z.infer<typeof storedSchema>;
const blank: Stored = { writer: DEFAULT_WRITER, told: false, uses: [], last: null };

async function read(): Promise<Stored> {
  try { return storedSchema.parse(JSON.parse(await readFile(file(), "utf8"))); } catch { return { ...blank }; }
}
// One change at a time, so two scripts made together are both counted.
let turn: Promise<unknown> = Promise.resolve();
function change(update: (now: Stored) => Partial<Stored>): Promise<Stored> {
  const next = turn.then(async () => { const now = await read(), saved = { ...now, ...update(now) }; await writeFileAtomic(file(), JSON.stringify(saved)); return saved; });
  turn = next.catch(() => {});
  return next;
}
const view = (stored: Stored): WriterState => ({ writer: stored.writer, told: stored.told, used: recentUses(stored.uses, Date.now()).length, cap: WEEKLY_ASTRA, last: stored.writer === "astra" ? stored.last : null });

export const writerState = async () => view(await read());
/** A choice, in Réglages or in the first message: either way it has been told. */
export const chooseWriter = async (writer: ScriptWriter) => view(await change(() => ({ writer, told: true, last: null })));

/**
 * One script. Astra writes it unless the learner chose Luna, the week's cap is reached or little of the
 * Codex allowance is left; and if Astra can't, for whatever reason, Luna does. It never fails for being Astra.
 */
export async function writeScript(prompt: string, options: Omit<GenerateOptions, "feature" | "task">): Promise<string> {
  const luna = () => generate("codex-cli", prompt, { ...options, feature: "spoken-script", task: "atelier-writing" });
  const state = await read();
  const { writer, reason } = pickWriter(state, state.writer === "astra" ? ((await codexLimits())?.weekLeft ?? null) : null, Date.now());
  const note = (why: WriterReason) => why === "chosen" ? null : { reason: why, at: new Date().toISOString() };
  if (writer === "luna") {
    if (reason !== "chosen") await change(() => ({ last: note(reason) }));
    return luna();
  }
  await change((now) => ({ uses: [...recentUses(now.uses, Date.now()), new Date().toISOString()] }));
  try {
    const reply = await generate("codex-cli", prompt, { ...options, feature: "spoken-script", task: "spoken-script" });
    await change(() => ({ last: null }));
    return reply;
  } catch (error) {
    if (classifyGenerationError(error) === "cancelled" || options.signal?.aborted) throw error;
    await change(() => ({ last: note("refused") }));
    return luna();
  }
}
