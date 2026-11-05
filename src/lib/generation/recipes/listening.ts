import { z } from "zod";
import { parseGeneratedJson } from "@/lib/ai/parse-generated-json";
import { emotionLabels, listeningChannel, sceneLabels, communicationModes } from "@/lib/listening-scene";
import { checkListeningExercise, type QuizDefectCode } from "@/lib/quiz/checks";
import {
  checkSpokenDialogue,
  listeningExerciseSchema,
  listeningTypes,
  repeatedPoints,
  spokenFigures,
  type ListeningExercise,
} from "@/lib/schedule/listening-content";
import { checkConversationChannels, checkListeningContinuation } from "@/lib/schedule/listening-continuation";
import type { Activity } from "@/lib/schedule/planner";
import { listeningFactualSource } from "@/lib/server/listening-factual-source";
import type { CodexReasoning } from "../config";
import { PartDefectError, type DefectDraft } from "../engine/defects";
import type { GenerationRecipe, PartRunContext, RecipePart } from "../engine/recipe";
import { RunnerInterrupt } from "../runner/jobs";
import {
  listeningDocumentPrompt,
  listeningDocumentRepairPrompt,
  listeningPlanPrompt,
  listeningPlanRepairPrompt,
  type ListeningPromptContext,
  type NumberedTurn,
} from "./listening-prompts";

/**
 * The listening document: source, cast and plan, then the spoken words. It ends at the
 * document on purpose. The questions stage (6.3) continues from the `document` part, whose
 * output is a `QuestionDocument`, and adds its parts next to `listeningDocumentParts`.
 * Not on the API allowlist and not registered with any worker. `listening` stays on
 * `legacy` in `flags.ts` until 6.6.
 */
export const LISTENING_RECIPE = "listening";

const channels = ["direct", "phone", "voicemail", "loudspeaker"] as const;
const intents = ["question", "reassure", "propose", "disagree", "decide", "reflect", "acknowledge", "narrate"] as const;
const emotions = Object.keys(emotionLabels) as [keyof typeof emotionLabels, ...(keyof typeof emotionLabels)[]];
const settings = Object.keys(sceneLabels) as [keyof typeof sceneLabels, ...(keyof typeof sceneLabels)[]];

/** What the caller (6.6) gathers before starting the job, all saved in the job's input. */
export const listeningInputSchema = z.object({
  activity: z.custom<Activity>((value) => !!value && typeof value === "object"),
  requestId: z.string().min(1),
  /** Earlier versions of this activity, newest first. */
  recent: z.array(z.custom<ListeningExercise>()).default([]),
  /** Versions the learner worked on, for a planned new version: the story continues from them. */
  storyVersions: z.array(z.custom<ListeningExercise>()).default([]),
  /** `threadContextFor`: the day's rules and the earlier steps' real content. */
  threadContext: z.string().default(""),
  /** Compact views of what was already practised today. */
  sameDay: z.array(z.unknown()).default([]),
  availableScenes: z.array(z.string()).default([]),
  preferredScenes: z.array(z.string()).default([]),
});
export type ListeningInput = z.input<typeof listeningInputSchema>;

const nullable = (schema: Record<string, unknown>) => ({ anyOf: [schema, { type: "null" }] });
const text = { type: "string" };
const strict = (properties: Record<string, unknown>) => ({
  type: "object",
  additionalProperties: false,
  required: Object.keys(properties),
  properties,
});

/** Strict, so Codex holds the reply to it through `--output-schema`. Sizes are checked after. */
export const planReplySchema = strict({
  listeningType: { type: "string", enum: [...listeningTypes] },
  title: text,
  activityMission: nullable(text),
  instructions: text,
  hints: { type: "array", items: text },
  scene: strict({ setting: { type: "string", enum: settings }, description: text }),
  speakers: {
    type: "array",
    items: strict({
      id: text,
      name: text,
      gender: { type: "string", enum: ["female", "male"] },
      role: text,
      channel: { type: "string", enum: [...channels] },
    }),
  },
  plan: strict({
    communicationMode: { type: "string", enum: [...communicationModes] },
    listeningPerspective: text,
    situation: text,
    speakerGoals: {
      type: "array",
      items: strict({
        speakerId: text,
        personality: text,
        baselineEmotion: { type: "string", enum: emotions },
        intention: text,
      }),
    },
    beats: { type: "array", items: strict({ purpose: text }) },
  }),
});

const turnReplySchema = strict({
  beat: { type: "integer" },
  speakerId: text,
  text,
  intent: { type: "string", enum: [...intents] },
  emotion: { type: "string", enum: emotions },
  emotionReason: nullable(text),
  channel: nullable({ type: "string", enum: [...channels] }),
  pauseAfterMs: nullable({ type: "integer" }),
  audioCues: {
    type: "array",
    items: strict({ before: text, tag: text, reason: text, triggerTurn: { type: "integer" } }),
  },
});

export const documentReplySchema = strict({ turns: { type: "array", items: turnReplySchema } });

/** A repair names only the lines that change. */
export const documentEditsReplySchema = strict({
  edits: {
    type: "array",
    items: strict({
      action: { type: "string", enum: ["replace", "delete", "insert_after"] },
      index: { type: "integer" },
      turn: nullable(turnReplySchema),
    }),
  },
});

const sized = listeningExerciseSchema.shape;
const planSchema = z.object({
  listeningType: sized.listeningType,
  title: sized.title,
  activityMission: z.string().trim().min(20).max(400).nullable().default(null),
  instructions: sized.instructions,
  hints: z.array(z.string().trim().min(1).max(1000)).max(5).default([]),
  scene: z.object({ setting: z.enum(settings), description: z.string().trim().min(3).max(180) }),
  speakers: z
    .array(
      z.object({
        id: z.string().trim().min(1).max(40),
        name: z.string().trim().min(1).max(80),
        gender: z.enum(["female", "male"]),
        role: z.string().trim().min(3).max(250),
        channel: z.enum(channels),
      }),
    )
    .min(1)
    .max(4),
  plan: z.object({
    communicationMode: z.enum(communicationModes),
    listeningPerspective: z.string().trim().min(5).max(300),
    situation: z.string().min(10).max(600),
    speakerGoals: z
      .array(
        z.object({
          speakerId: z.string(),
          personality: z.string().min(5).max(250),
          baselineEmotion: z.enum(emotions),
          intention: z.string().min(5).max(250),
        }),
      )
      .min(1)
      .max(4),
    beats: z.array(z.object({ purpose: z.string().min(5).max(250) })).min(1).max(10),
  }),
});
export type ListeningPlan = z.infer<typeof planSchema>;

const documentReplyTurn = z.object({
  beat: z.number().int(),
  speakerId: z.string().trim().min(1).max(40),
  text: z.string().trim().min(1).max(2000),
  intent: z.enum(intents),
  emotion: z.preprocess(
    // An emotion off the list means nothing to the voices: the old path reads it as neutral too.
    (value) => (typeof value === "string" && !(emotions as readonly string[]).includes(value) ? "neutral" : value),
    z.enum(emotions),
  ),
  emotionReason: z.string().trim().min(5).max(300).nullish(),
  channel: z.enum(channels).nullish(),
  pauseAfterMs: z.number().nullish(),
  audioCues: z.array(z.unknown()).nullish(),
});
const documentReply = z.object({ turns: z.array(documentReplyTurn).min(1).max(40) });
type ReplyTurn = z.infer<typeof documentReplyTurn>;
const documentEditsReply = z.object({
  edits: z.array(
    z.object({
      action: z.enum(["replace", "delete", "insert_after"]),
      index: z.number().int(),
      turn: documentReplyTurn.nullish(),
    }),
  ),
});
export type DocumentEdit = z.infer<typeof documentEditsReply>["edits"][number];

const turnsWithBeats = (document: ListeningDocument) => {
  const beatOf = new Map<number, number>();
  document.dialoguePlan?.beats.forEach((beat, beatIndex) => beat.turnIndexes.forEach((turn) => beatOf.set(turn, beatIndex)));
  return document.turns.map((turn, index) => ({ ...turn, beat: beatOf.get(index) ?? 0 })) as ReplyTurn[];
};

/**
 * Applies a repair's edits to the lines as they stood. An edit on a line that doesn't exist
 * is ignored. An audio cue follows the line that caused it, or goes if that line went.
 */
export function applyDocumentEdits(turns: ReplyTurn[], edits: DocumentEdit[]) {
  const deleted = new Set<number>();
  const replaced = new Map<number, ReplyTurn>();
  const inserted = new Map<number, ReplyTurn[]>();
  for (const edit of edits) {
    if (edit.action === "insert_after" && edit.turn && edit.index >= -1 && edit.index < turns.length)
      inserted.set(edit.index, [...(inserted.get(edit.index) ?? []), edit.turn]);
    if (edit.index < 0 || edit.index >= turns.length) continue;
    if (edit.action === "delete") deleted.add(edit.index);
    if (edit.action === "replace" && edit.turn) replaced.set(edit.index, edit.turn);
  }
  const merged: { turn: ReplyTurn; from: number | null }[] = (inserted.get(-1) ?? []).map((turn) => ({ turn, from: null }));
  turns.forEach((turn, index) => {
    if (!deleted.has(index)) merged.push({ turn: replaced.get(index) ?? turn, from: index });
    for (const extra of inserted.get(index) ?? []) merged.push({ turn: extra, from: null });
  });
  const newIndex = new Map(merged.flatMap(({ from }, index) => (from === null ? [] : [[from, index] as const])));
  return merged.map(({ turn, from }) => {
    // A new line's cues are written in the new numbering; `usableCues` still checks them.
    if (from === null || !turn.audioCues?.length) return turn;
    return {
      ...turn,
      audioCues: turn.audioCues.flatMap((raw) => {
        const cue = raw as { triggerTurn?: unknown };
        const moved = typeof cue.triggerTurn === "number" ? newIndex.get(cue.triggerTurn) : undefined;
        return moved === undefined ? [] : [{ ...cue, triggerTurn: moved }];
      }),
    };
  });
}

const cueSchema = listeningExerciseSchema.shape.turns.element.shape.audioCues.unwrap().element;

/** A cue is optional direction. One that can't be placed is removed, not worth a rewrite. */
function usableCues(turn: ReplyTurn, index: number) {
  let removed = 0;
  const cues: z.infer<typeof cueSchema>[] = [];
  for (const raw of turn.audioCues ?? []) {
    const cue = cueSchema.safeParse(raw);
    if (
      cue.success &&
      cues.length < 3 &&
      cue.data.triggerTurn < index &&
      turn.text.includes(cue.data.before) &&
      turn.text.indexOf(cue.data.before) === turn.text.lastIndexOf(cue.data.before)
    )
      cues.push(cue.data);
    else removed += 1;
  }
  return { cues, removed };
}

const documentSchema = listeningExerciseSchema.omit({ questions: true, positionsBalanced: true });
/** The document in the shape the player reads, without questions. `kind` is what the
 * questions stage reads it by. */
export type ListeningDocument = z.infer<typeof documentSchema> & { kind: "listening" };

/** Builds the document from the plan and the turns. Each turn says its beat, so the plan's
 * turn indexes are derived here and can't disagree with the turns. */
export function buildListeningDocument(
  plan: ListeningPlan,
  turns: ReplyTurn[],
  sources: ListeningExercise["sources"],
) {
  const lastBeat = plan.plan.beats.length - 1;
  let cuesRemoved = 0;
  const beats = plan.plan.beats.map((beat) => ({ purpose: beat.purpose, turnIndexes: [] as number[] }));
  let current = 0;
  // Nothing on beat 0 and something past the last beat: the model counted from one.
  const shift = !turns.some((turn) => turn.beat === 0) && turns.some((turn) => turn.beat === lastBeat + 1) ? 1 : 0;
  const built = turns.map((turn, index) => {
    const beat = turn.beat - shift;
    // A beat off the plan stays with the turn before it.
    if (beat >= 0 && beat <= lastBeat) current = beat;
    beats[current].turnIndexes.push(index);
    const { cues, removed } = usableCues(turn, index);
    cuesRemoved += removed;
    return {
      speakerId: turn.speakerId,
      text: turn.text,
      intent: turn.intent,
      emotion: turn.emotion,
      ...(turn.emotionReason ? { emotionReason: turn.emotionReason } : {}),
      ...(turn.channel ? { channel: turn.channel } : {}),
      ...(turn.pauseAfterMs != null ? { pauseAfterMs: Math.min(1400, Math.max(80, Math.round(turn.pauseAfterMs))) } : {}),
      ...(cues.length ? { audioCues: cues } : {}),
    };
  });
  const unusedBeats = beats.filter((beat) => !beat.turnIndexes.length).map((beat) => beat.purpose);
  const document: ListeningDocument = {
    kind: "listening",
    ...documentSchema.parse({
      format: "listening",
      listeningType: plan.listeningType,
      ...(sources?.length ? { sources } : {}),
      title: plan.title,
      ...(plan.activityMission ? { activityMission: plan.activityMission } : {}),
      instructions: plan.instructions,
      dialoguePlan: {
        communicationMode: plan.plan.communicationMode,
        listeningPerspective: plan.plan.listeningPerspective,
        situation: plan.plan.situation,
        speakerGoals: plan.plan.speakerGoals,
        beats: beats.filter((beat) => beat.turnIndexes.length),
      },
      scene: plan.scene,
      speakers: plan.speakers,
      turns: built,
      hints: plan.hints,
    }),
  };
  return { document, unusedBeats, cuesRemoved };
}

type SourceResult = Awaited<ReturnType<typeof listeningFactualSource>>;
export type SourceLoader = (activity: Activity, generate: (prompt: string) => Promise<string>) => Promise<SourceResult>;

/** Planned opinion pieces and explainers are local, fictional voices like the dialogues;
 * only news needs a real, checked source. Custom one-voice documents always do. */
export const needsFactualSource = (activity: Activity) =>
  activity.skill === "listening" &&
  !!activity.listeningPresentation &&
  activity.listeningPresentation !== "dialogue" &&
  (!activity.brief || activity.listeningPresentation === "news");

/** A planned day must still happen: without a usable source the one-voice format becomes
 * a dialogue on the same situation. The old path changes the activity the same way. */
function asDialogue(activity: Activity): Activity {
  const { listeningReferenceDate: _date, ...rest } = activity;
  return {
    ...rest,
    listeningPresentation: "dialogue",
    guidance: activity.guidance?.replace(
      /^Document : [^.]*\./u,
      `Document : une conversation entre deux ou trois personnes au sujet de « ${activity.brief?.mission?.topic || activity.brief?.theme} ».`,
    ),
  };
}

export type SourcePartOutput = { activity: Activity; source: SourceResult | null };

const inputOf = (jobInput: unknown) => listeningInputSchema.parse(jobInput);

function promptContext(jobInput: unknown, sourcePart: SourcePartOutput): ListeningPromptContext {
  const input = inputOf(jobInput);
  return { ...input, activity: sourcePart.activity, source: sourcePart.source };
}

const parseReply = (reply: string) => {
  try {
    return parseGeneratedJson(reply);
  } catch {
    throw new PartDefectError([
      { code: "malformed_output", severity: "critical", message: "La réponse n’est pas un JSON valide." },
    ]);
  }
};

const shapeDefect = (code: string, error: z.ZodError) =>
  new PartDefectError([
    {
      code,
      severity: "critical",
      message: `Forme de la réponse invalide : ${error.issues
        .slice(0, 5)
        .map((issue) => `${issue.path.join(".")} (${issue.message})`)
        .join(" ; ")}`,
    },
  ]);

/** One of the old throwing rules, as a defect with its own wording. */
function ruleDefect(code: string, rule: () => void, severity: DefectDraft["severity"] = "critical"): DefectDraft[] {
  try {
    rule();
    return [];
  } catch (error) {
    if (!(error instanceof Error)) throw error;
    return [{ code, severity, message: error.message }];
  }
}

/** The rules a plan can already break, so they cost a short repair and not a rewrite. */
export function checkListeningPlan(plan: ListeningPlan, activity: Activity, storyVersions: ListeningExercise[]) {
  const defects: DefectDraft[] = [];
  const add = (code: string, message: string) => defects.push({ code, severity: "critical", message });
  if (activity.listeningType && plan.listeningType !== activity.listeningType)
    add("listening_type", `Le type d’écoute demandé est ${activity.listeningType}. Respectez ce choix.`);
  if (activity.customTopic !== undefined && !plan.activityMission)
    add("mission_missing", "Fournissez activityMission, une mission concrète en français liée au contenu final.");
  const ids = plan.speakers.map((speaker) => speaker.id);
  if (new Set(ids).size !== ids.length)
    add("speaker_mismatch", "Chaque interlocuteur doit avoir un id unique.");
  if (new Set(plan.speakers.map((speaker) => speaker.name.trim().toLocaleLowerCase("fr"))).size !== ids.length)
    add("speaker_mismatch", "Chaque interlocuteur doit avoir un prénom distinct.");
  if (
    plan.plan.speakerGoals.length !== ids.length ||
    new Set(plan.plan.speakerGoals.map((goal) => goal.speakerId)).size !== ids.length ||
    plan.plan.speakerGoals.some((goal) => !ids.includes(goal.speakerId))
  )
    add("plan_incomplete", "Le plan doit donner une personnalité et une intention à chaque interlocuteur.");
  if (activity.listeningPresentation && activity.listeningPresentation !== "dialogue" && ids.length > 2)
    add(
      "speaker_mismatch",
      "Ce format a une voix principale et, au plus, une seconde personne qui intervient brièvement.",
    );
  if (/dialogue|conversation/i.test(`${activity.guidance || ""} ${activity.objective || ""}`) && ids.length < 2)
    add("speaker_mismatch", "Cette mission demande un dialogue avec au moins deux interlocuteurs.");
  const asExercise = {
    speakers: plan.speakers,
    turns: plan.speakers.map((speaker) => ({ speakerId: speaker.id, text: "" })),
  } as unknown as ListeningExercise;
  defects.push(
    ...ruleDefect("conversation_channels", () =>
      checkConversationChannels(asExercise, activity.listeningPresentation || "dialogue"),
    ),
  );
  if (storyVersions.length)
    defects.push(...ruleDefect("story_continuity", () => checkListeningContinuation(asExercise, storyVersions)));
  return defects;
}

/** Codes of `checkListeningExercise` that describe the document alone. Its other rules need
 * the questions, so they belong to the questions stage. */
const DOCUMENT_CODES: readonly QuizDefectCode[] = ["speaker_mismatch", "plan_incomplete", "transcript_length", "repeated_document", "audio_cue_invalid"];

const TALKS_ABOUT_ITSELF = /\b(?:pour résumer|en résumé|pour récapituler|(?:la|cette) source|l[’']article|(?:le|ce) (?:texte|document|bulletin|reportage))\b/giu;

/**
 * Spoken style is for people talking to each other. A broadcast or recorded voice keeps the
 * language of an announcement, so it isn't counted, and one live person alone isn't checked.
 */
export function peopleSpeakingLive(document: Pick<ListeningDocument, "speakers" | "turns">) {
  const speakerOf = new Map(document.speakers.map((speaker) => [speaker.id, speaker]));
  const turns = document.turns.filter((turn) => {
    const channel = listeningChannel(speakerOf.get(turn.speakerId) ?? {}, turn);
    return channel !== "loudspeaker" && channel !== "voicemail";
  });
  const live = new Set(turns.map((turn) => turn.speakerId));
  return { speakers: document.speakers.filter((speaker) => live.has(speaker.id)), turns };
}

/** Every old rule that reads only the document, in one list, each with its old wording. */
export async function checkListeningDocument(
  document: ListeningDocument,
  activity: Activity,
  recent: ListeningExercise[],
) {
  const exercise = { ...document, questions: [] } as unknown as ListeningExercise;
  const coded = await checkListeningExercise(exercise, { mode: "new", activity, recent });
  const defects: DefectDraft[] = coded
    .filter((defect) => DOCUMENT_CODES.includes(defect.code))
    .map((defect) => ({ code: defect.code, severity: "critical", message: defect.message }));
  const presentation = activity.listeningPresentation || "dialogue";
  defects.push(...ruleDefect("conversation_channels", () => checkConversationChannels(exercise, presentation)));
  if (presentation === "dialogue")
    defects.push(...ruleDefect("spoken_dialogue", () => checkSpokenDialogue(peopleSpeakingLive(document))));
  // A remark only, not a repair (manager's decision, 2026-11-06): on real replies no repair
  // fixed it, most firings looked false, and three repairs left the draft worse.
  const repeats = repeatedPoints(document.turns);
  if (repeats.length)
    defects.push({
      code: "repeated_point",
      severity: "note",
      message: `La même idée revient dans des passages séparés, sans rien ajouter. Développe chaque idée une seule fois et remplace la répétition par une nouvelle raison, un exemple ou une conclusion qui fait le bilan : ${repeats
        .slice(0, 3)
        .map(([first, again]) => `« ${first} » / « ${again} »`)
        .join(" ; ")}`,
    });
  // The old path only had this in its factual audit, so a one-voice document with no source
  // never got it. The prompt alone did not hold on real replies.
  if (presentation !== "dialogue") {
    const meta = document.turns.flatMap((turn) => turn.text.match(TALKS_ABOUT_ITSELF) ?? []);
    if (meta.length)
      defects.push({
        code: "talks_about_itself",
        severity: "soft",
        message: `Les paroles commentent le document ou le récapitulent au lieu de dire les faits : ${[...new Set(meta)].map((words) => `« ${words} »`).join(", ")}. Dis simplement les faits ; ne parle ni du document, du bulletin, de l’article, du texte ou de la source, et ne termine pas par un résumé de ce qui précède.`,
      });
  }
  // Quality preferences get one repair and then ship, as on the old path.
  const figures = spokenFigures(document.turns);
  if ((presentation === "argument" || presentation === "explainer") && figures > 3)
    defects.push({
      code: "too_many_figures",
      severity: "soft",
      message: `${figures} chiffres, pourcentages ou années : le propos ressemble à un cours. Garde deux ou trois chiffres au plus, arrondis comme à l’oral (« presque un sur cinq », « depuis le Covid »), et remplace les autres par des situations concrètes du quotidien.`,
    });
  return defects;
}

const repairDefects = (repair: NonNullable<PartRunContext["repair"]>) =>
  repair.defects.map(({ code, message }) => ({ code, message }));

/** A part's output and the defects its checks found on that try. A `check` can't read the
 * job's input, so they are worked out in `run` and travel beside the output. */
type Checked<T> = T & { checks: DefectDraft[] };

function withoutChecks(output: unknown) {
  if (!output || typeof output !== "object") return output;
  const { checks: _checks, ...rest } = output as Record<string, unknown>;
  return rest;
}

export const listeningSourcePart = (loadSource: SourceLoader = listeningFactualSource): RecipePart => ({
  key: "source",
  stage: "plan",
  async run({ jobInput, signal, complete }) {
    const { activity } = inputOf(jobInput);
    if (!needsFactualSource(activity)) return { activity, source: null } satisfies SourcePartOutput;
    try {
      const source = await loadSource(activity, async (prompt) => {
        const { text: reply } = await complete({ prompt, responseFormat: { type: "json" } });
        return reply;
      });
      return { activity, source } satisfies SourcePartOutput;
    } catch (error) {
      // A stop or pause is the engine's. A custom document with no source fails with its own message.
      if (!activity.brief || signal.aborted || error instanceof RunnerInterrupt) throw error;
      return { activity: asDialogue(activity), source: null } satisfies SourcePartOutput;
    }
  },
});

/** Reasoning of a first try. Repairs always follow the engine's ladder. */
export type ListeningReasoning = { plan?: CodexReasoning; document?: CodexReasoning };

export const listeningPlanPart = (reasoning: ListeningReasoning = {}): RecipePart => ({
  key: "plan",
  stage: "plan",
  needs: ["source"],
  async run({ deps, jobInput, repair, complete }) {
    const context = promptContext(jobInput, deps.source as SourcePartOutput);
    const prompt = repair
      ? listeningPlanRepairPrompt(context, repairDefects(repair), withoutChecks(repair.previous))
      : listeningPlanPrompt(context);
    const { text: reply } = await complete({
      prompt,
      responseFormat: { type: "json-schema", name: "listening_plan", schema: planReplySchema },
      ...(!repair && reasoning.plan ? { reasoning: reasoning.plan } : {}),
    });
    const parsed = planSchema.safeParse(parseReply(reply));
    if (!parsed.success) throw shapeDefect("plan_shape", parsed.error);
    return {
      ...parsed.data,
      checks: checkListeningPlan(parsed.data, context.activity, context.storyVersions),
    } satisfies Checked<ListeningPlan>;
  },
  check: (output) => (output as Checked<ListeningPlan>).checks,
});

export type ListeningRemark = { code: string; message: string };
type DocumentTry = Checked<ListeningDocument> & { adjustments: string[]; remarks: ListeningRemark[] };

export const listeningDocumentPart = (reasoning: ListeningReasoning = {}): RecipePart => ({
  key: "document",
  stage: "document",
  needs: ["source", "plan"],
  async run({ deps, jobInput, repair, complete }) {
    const sourcePart = deps.source as SourcePartOutput;
    const plan = withoutChecks(deps.plan as Checked<ListeningPlan>) as ListeningPlan;
    const context = promptContext(jobInput, sourcePart);
    const previous = repair?.previous as ListeningDocument | null | undefined;
    let turns: ReplyTurn[];
    if (repair && previous) {
      // Only what changes comes back. With no usable earlier reply, the part starts over below.
      const current = turnsWithBeats(previous);
      const numbered = current.map((turn, index): NumberedTurn => ({
        index,
        beat: turn.beat,
        speakerId: turn.speakerId,
        text: turn.text,
        intent: turn.intent,
        emotion: turn.emotion,
      }));
      const { text: reply } = await complete({
        prompt: listeningDocumentRepairPrompt(context, plan, repairDefects(repair), numbered),
        responseFormat: { type: "json-schema", name: "listening_document_edits", schema: documentEditsReplySchema },
      });
      const parsed = documentEditsReply.safeParse(parseReply(reply));
      if (!parsed.success) throw shapeDefect("document_shape", parsed.error);
      turns = applyDocumentEdits(current, parsed.data.edits);
    } else {
      const { text: reply } = await complete({
        prompt: listeningDocumentPrompt(context, plan),
        responseFormat: { type: "json-schema", name: "listening_document", schema: documentReplySchema },
        ...(!repair && reasoning.document ? { reasoning: reasoning.document } : {}),
      });
      const parsed = documentReply.safeParse(parseReply(reply));
      if (!parsed.success) throw shapeDefect("document_shape", parsed.error);
      turns = parsed.data.turns;
    }
    let built: ReturnType<typeof buildListeningDocument>;
    try {
      built = buildListeningDocument(plan, turns, sourcePart.source?.sources);
    } catch (error) {
      if (error instanceof z.ZodError) throw shapeDefect("document_shape", error);
      throw error;
    }
    const found = await checkListeningDocument(built.document, sourcePart.activity, context.recent);
    const toRepair = found.filter((defect) => defect.severity !== "note");
    const remarks = found
      .filter((defect) => defect.severity === "note")
      .map(({ code, message }) => ({ code, message }));
    // Not reported as defects: the engine repairs anything a part's own check reports, even
    // a note, and these need no repair. They reach the result so they stay visible.
    const adjustments = [
      ...built.unusedBeats.map((purpose) => `Un temps du plan n’a aucune réplique : ${purpose}`),
      ...(built.cuesRemoved ? [`${built.cuesRemoved} indication(s) audio impossible(s) à placer, retirée(s).`] : []),
    ];
    // The output is the document itself, so the questions stage can read it directly.
    return { ...built.document, checks: toRepair, adjustments, remarks } satisfies DocumentTry;
  },
  check: (output) => (output as DocumentTry).checks,
});

export const listeningDocumentParts = (loadSource?: SourceLoader, reasoning?: ListeningReasoning): RecipePart[] => [
  listeningSourcePart(loadSource),
  listeningPlanPart(reasoning),
  listeningDocumentPart(reasoning),
];

export type ListeningDocumentResult = {
  document: ListeningDocument;
  /** The activity as generated: a planned document with no source became a dialogue. */
  activity: Activity;
  /** What the app changed by itself instead of asking for a repair. */
  adjustments: string[];
  /** What the checks noticed and left alone, such as a repeated point. */
  remarks: ListeningRemark[];
};

export function listeningDocumentResult(outputs: Record<string, unknown>): ListeningDocumentResult {
  const { checks: _checks, adjustments, remarks, ...document } = outputs.document as DocumentTry;
  return {
    document: document as ListeningDocument,
    activity: (outputs.source as SourcePartOutput).activity,
    adjustments,
    remarks,
  };
}

export const listeningRecipeFor = (loadSource?: SourceLoader, reasoning?: ListeningReasoning): GenerationRecipe => ({
  name: LISTENING_RECIPE,
  parts: listeningDocumentParts(loadSource, reasoning),
  assemble: {
    run: async ({ outputs }) => listeningDocumentResult(outputs),
  },
});

export const listeningRecipe = listeningRecipeFor();
