import { db } from "./db";
import type { Provider } from "./ai/client";
import { parseJson } from "./schemas";
import {
  normalizeWord,
  wordDetailsSchema,
  rawWordDetailsSchema,
  type WordDetails,
} from "./vocabulary";
import {
  cardPrompt,
  validateCore,
  validateComplete,
  familyTargets,
  findFamilyEntry,
  generatedCore,
  generatedFamilyBatch,
  coreUpgradePlan,
  coreUpgradePrompt,
  upgradeCore,
  contentMetadata,
  refreshSavedCard,
  CARD_CONTENT_VERSION,
  type CardGenerator,
  generateVocabularyCard,
} from "./vocabulary-cards";
import { addFrenchInflections } from "./french-morphology";

type Entry = {
  id?: string;
  word?: WordDetails;
  originalJson?: string | null;
  revision?: number;
  state: "pending" | "done" | "failed" | "skipped";
  error?: string;
  label?: string;
};

export async function retryCardJob(jobId: string) {
  const job = await db.practiceSession.findUniqueOrThrow({
    where: { id: jobId },
  });
  if (job.kind !== "vocabulary_update_job")
    throw new Error("Tâche incompatible.");
  const meta: Meta = JSON.parse(job.metaJson!);
  if (job.status === "processing" && (meta.leaseUntil || 0) > Date.now())
    throw new Error("Une fiche est déjà en préparation.");
  const queue: Entry[] = JSON.parse(job.questionsJson);
  queue.forEach((entry) => {
    if (entry.state === "failed") {
      entry.state = "pending";
      delete entry.error;
    }
  });
  const next = await db.practiceSession.updateMany({
    where: {
      id: jobId,
      metaJson: job.metaJson,
      questionsJson: job.questionsJson,
    },
    data: {
      status: "paused",
      questionsJson: JSON.stringify(queue),
      metaJson: JSON.stringify({ ...meta, cursor: 0, leaseUntil: undefined }),
    },
  });
  if (!next.count) throw new Error("Cette tâche a changé.");
  return jobView(
    await db.practiceSession.findUniqueOrThrow({ where: { id: jobId } }),
  );
}
type Meta = {
  mode: "series" | "update";
  cursor: number;
  leaseUntil?: number;
  provider: Provider;
  elapsedMs?: number;
  scopeKey?: string;
  force?: boolean;
  seed?: {
    count: number;
    theme: string;
    requiredWords?: string[];
    focus?: Parameters<typeof import("./vocabulary").vocabularyPrompt>[2];
  };
};
export async function createCardJob(
  mode: Meta["mode"],
  provider: Provider,
  words?: WordDetails[],
  seed?: Meta["seed"],
  scope?: { ids: string[]; key: string },
) {
  let queue: Entry[] = [];
  if (mode === "series")
    queue = (words || []).map((word) => ({ word, state: "pending" }));
  else {
    const items = await db.vocabularyItem.findMany({
      where: { saved: true, ...(scope ? { id: { in: scope.ids } } : {}) },
      orderBy: { createdAt: "asc" },
    });
    for (const item of items) {
      const metadata = await contentMetadata(item.id);
      let current = false;
      try {
        validateComplete(JSON.parse(item.detailsJson || "null"));
        current = metadata?.cardContentVersion === CARD_CONTENT_VERSION;
      } catch {}
      if (scope || !current)
        queue.push({ id: item.id, label: item.french, state: "pending" });
    }
  }
  return db.practiceSession.create({
    data: {
      kind:
        mode === "series" ? "vocabulary_series_draft" : "vocabulary_update_job",
      status: "paused",
      questionsJson: JSON.stringify(queue),
      metaJson: JSON.stringify({
        mode,
        cursor: 0,
        provider,
        seed,
        scopeKey: scope?.key,
        force: !!scope,
      } satisfies Meta),
    },
  });
}
export function jobView(
  job: {
    id: string;
    status: string;
    questionsJson: string;
    metaJson: string | null;
  },
  prompt?: string,
) {
  const queue: Entry[] = JSON.parse(job.questionsJson),
    meta: Meta = JSON.parse(job.metaJson!);
  return {
    jobId: job.id,
    status: job.status,
    ready:
      (!meta.seed || queue.length >= meta.seed.count) &&
      meta.cursor >= queue.length,
    total: meta.seed?.count || queue.length,
    preparedWords: queue.filter((e) => !!e.word).length,
    preparedFamilies: queue.reduce(
      (count, e) => count + (e.word?.familyPreviews.length || 0),
      0,
    ),
    phase: meta.seed && queue.length < meta.seed.count ? "words" : "families",
    completed: queue.filter((e) => e.state === "done").length,
    skipped: queue.filter((e) => e.state === "skipped").length,
    failed: queue.filter((e) => e.state === "failed").length,
    failures: queue
      .filter((e) => e.state === "failed")
      .map((e) => ({
        id: e.id,
        word: e.word?.french || e.label,
        error: e.error,
      })),
    currentWord: queue[meta.cursor]?.word?.french || queue[meta.cursor]?.label,
    elapsedMs: meta.elapsedMs || 0,
    currentStage: queue[meta.cursor]?.word
      ? "Famille et validation"
      : "Définition, exemples et relations",
    currentFamilies: queue[meta.cursor]?.word?.familyPreviews.length || 0,
    totalCurrentFamilies: queue[meta.cursor]?.word
      ? familyTargets(queue[meta.cursor].word!).length
      : 0,
    words:
      meta.mode === "series"
        ? queue.map((e) => e.word).filter(Boolean)
        : undefined,
    prompt,
  };
}
export async function advanceCardJob(
  jobId: string,
  provider: Provider,
  response?: string,
  call: CardGenerator = generateVocabularyCard,
) {
  const job = await db.practiceSession.findUniqueOrThrow({
    where: { id: jobId },
  });
  if (
    ![
      "vocabulary_series_draft",
      "vocabulary_update_job",
      "word_enrichment_draft",
      "random_word_draft",
    ].includes(job.kind)
  )
    throw new Error("Tâche incompatible.");
  const meta: Meta = JSON.parse(job.metaJson!),
    queue: Entry[] = JSON.parse(job.questionsJson);
  if (job.status === "processing" && (meta.leaseUntil || 0) > Date.now())
    throw new Error("Une fiche est déjà en préparation.");
  const claim = await db.practiceSession.updateMany({
    where: {
      id: jobId,
      status: job.status,
      questionsJson: job.questionsJson,
      metaJson: job.metaJson,
    },
    data: {
      status: "processing",
      metaJson: JSON.stringify({ ...meta, leaseUntil: Date.now() + 600000 }),
    },
  });
  if (!claim.count)
    throw new Error("Cette tâche a changé. Rechargez son état.");
  let prompt: string | undefined;
  while (meta.cursor < queue.length && queue[meta.cursor].state !== "pending")
    meta.cursor++;
  const entry = queue[meta.cursor];
  const startedAt = Date.now();
  const cachedCore = (french: string, category: string) => {
    for (const row of queue) {
      const candidates = row.word
        ? [
            row.word,
            ...row.word.familyPreviews.map((preview) => preview.details),
          ]
        : [];
      for (const candidate of candidates) {
        if (
          normalizeWord(candidate.french) === normalizeWord(french) &&
          candidate.partOfSpeech === category
        ) {
          try {
            return validateCore(candidate);
          } catch {}
        }
      }
    }
    return undefined;
  };
  try {
    if (meta.seed && queue.length < meta.seed.count) {
      const required = meta.seed.requiredWords?.find(
        (word) =>
          !queue.some(
            (entry) =>
              entry.word &&
              normalizeWord(entry.word.french) === normalizeWord(word),
          ),
      );
      if (required) {
        const known = await db.vocabularyItem.findMany({
          select: { french: true, detailsJson: true },
        });
        let word: WordDetails | undefined;
        const saved = known.find(
          (item) => normalizeWord(item.french) === normalizeWord(required),
        );
        if (saved?.detailsJson)
          try {
            word = validateCore(JSON.parse(saved.detailsJson));
          } catch {}
        if (!word && provider === "manual" && !response)
          prompt = cardPrompt(required);
        else {
          word ||= await generatedCore(
            required,
            undefined,
            provider,
            response,
            call,
          );
          queue.push({ word, state: "pending" });
        }
        const next = await db.practiceSession.update({
          where: { id: jobId },
          data: {
            status: "paused",
            questionsJson: JSON.stringify(queue),
            metaJson: JSON.stringify({
              ...meta,
              provider,
              leaseUntil: undefined,
              elapsedMs: (meta.elapsedMs || 0) + Date.now() - startedAt,
            }),
          },
        });
        return jobView(next, prompt);
      }
      const {
        vocabularyPrompt,
        dailyWordsSchema,
        findDuplicateVocabularyWords,
      } = await import("./vocabulary");
      const targetLength =
        queue.length + Math.min(4, meta.seed.count - queue.length);
      const known = await db.vocabularyItem.findMany({
        select: { french: true },
      });
      const excluded = [
        ...known.map((item) => item.french),
        ...queue.map((item) => item.word!.french),
      ];
      const replacementPrompt = () =>
        vocabularyPrompt(
          meta.seed!.theme,
          targetLength - queue.length,
          meta.seed!.focus,
          excluded,
        );
      if (provider === "manual" && !response)
        prompt = await replacementPrompt();
      else {
        let correction = "";
        for (let attempt = 0; attempt < 3; attempt++) {
          const count = targetLength - queue.length;
          const output =
            response ??
            (await call(provider, (await replacementPrompt()) + correction));
          try {
            const batch = dailyWordsSchema.parse(parseJson(output));
            if (batch.words.length !== count)
              throw new Error(`Il faut exactement ${count} mots dans ce lot.`);
            const duplicates: string[] = [];
            for (const word of batch.words) {
              if (
                findDuplicateVocabularyWords([word.french], excluded).length
              ) {
                duplicates.push(word.french);
                continue;
              }
              validateCore(word);
              queue.push({
                word: await addFrenchInflections(word),
                state: "pending",
              });
              excluded.push(word.french);
            }
            response = undefined;
            if (queue.length >= targetLength) break;
            if (provider === "manual") {
              prompt = await replacementPrompt();
              break;
            }
            correction = `\nRemplace uniquement les mots répétés (${duplicates.join(", ")}). Les mots valides sont conservés : ne les renvoie pas.`;
            if (attempt === 2)
              throw new Error(
                `Il manque ${targetLength - queue.length} mots inédits après plusieurs propositions répétées. Reprenez la préparation.`,
              );
          } catch (error) {
            if (response || attempt === 2 || provider === "manual") throw error;
            correction = `\nCorrige ce lot : ${error instanceof Error ? error.message : String(error)}`;
          }
        }
      }
      meta.elapsedMs = (meta.elapsedMs || 0) + Date.now() - startedAt;
      const next = await db.practiceSession.update({
        where: { id: jobId },
        data: {
          status: "paused",
          questionsJson: JSON.stringify(queue),
          metaJson: JSON.stringify({
            ...meta,
            provider,
            leaseUntil: undefined,
          }),
        },
      });
      return jobView(next, prompt);
    }
    if (entry) {
      if (entry.id && !entry.word) {
        const item = await db.vocabularyItem.findUnique({
          where: { id: entry.id },
        });
        if (!item || !item.saved) {
          entry.state = "skipped";
          meta.cursor++;
        } else {
          const metadata = await contentMetadata(item.id);
          try {
            validateComplete(JSON.parse(item.detailsJson || "null"));
            if (
              job.kind === "vocabulary_update_job" &&
              metadata?.cardContentVersion === CARD_CONTENT_VERSION &&
              !meta.force
            ) {
              entry.state = "skipped";
              meta.cursor++;
            }
          } catch {}
          if (entry.state === "pending") {
            if (entry.revision === undefined) {
              entry.originalJson = item.detailsJson;
              entry.revision = metadata?.contentRevision || 0;
            }
            // Existing content is a reference only; versioned refresh requests a new core.
            const corePrompt = cardPrompt(item.french, item.partOfSpeech, item);
            let upgrade: ReturnType<typeof coreUpgradePlan>;
            try {
              if (!meta.force)
                upgrade = coreUpgradePlan(
                  JSON.parse(item.detailsJson || "null"),
                );
            } catch {}
            const prepared =
              !meta.force && item.partOfSpeech
                ? cachedCore(item.french, item.partOfSpeech)
                : undefined;
            if (
              prepared &&
              prepared.english.trim().toLocaleLowerCase("en") ===
                item.english.trim().toLocaleLowerCase("en")
            )
              entry.word = prepared;
            else if (provider === "manual" && !response)
              prompt = upgrade ? coreUpgradePrompt(upgrade) : corePrompt;
            else if (upgrade) {
              entry.word = await upgradeCore(upgrade, provider, response, call);
              response = undefined;
            } else {
              entry.word = await generatedCore(
                item.french,
                item.partOfSpeech,
                provider,
                response,
                call,
                item,
              );
              response = undefined;
            }
          }
        }
      }
      if (entry.state === "pending" && entry.word && !prompt) {
        let valid = false;
        try {
          validateCore(entry.word);
          valid = true;
        } catch {}
        if (!valid) {
          if (provider === "manual" && !response)
            prompt = cardPrompt(entry.word.french, entry.word.partOfSpeech);
          else {
            entry.word = await generatedCore(
              entry.word.french,
              entry.word.partOfSpeech,
              provider,
              response,
              call,
            );
            response = undefined;
          }
        } else {
          const missing = familyTargets(entry.word).filter(
            (t) =>
              !entry.word!.familyPreviews.some(
                (p) =>
                  normalizeWord(p.french) === normalizeWord(t.form) &&
                  p.partOfSpeech === t.partOfSpeech,
              ),
          );
          const target = missing[0];
          if (provider !== "manual" && missing.length > 1) {
            const requests: {
              form: string;
              partOfSpeech: string;
              entryId?: string;
              upgrade?: NonNullable<ReturnType<typeof coreUpgradePlan>>;
            }[] = [];
            for (const member of missing) {
              const existing = await findFamilyEntry(
                member.form,
                member.partOfSpeech!,
              );
              let details = cachedCore(member.form, member.partOfSpeech!);
              if (
                !details &&
                existing?.detailsJson &&
                (await contentMetadata(existing.id))?.cardContentVersion ===
                  CARD_CONTENT_VERSION
              ) {
                try {
                  details = validateCore(JSON.parse(existing.detailsJson));
                } catch {}
              }
              if (details)
                entry.word.familyPreviews.push({
                  french: member.form,
                  partOfSpeech: member.partOfSpeech!,
                  ...(existing ? { entryId: existing.id } : {}),
                  details: rawWordDetailsSchema.parse(details),
                });
              else {
                let upgrade: ReturnType<typeof coreUpgradePlan>;
                try {
                  upgrade = coreUpgradePlan(
                    JSON.parse(existing?.detailsJson || "null"),
                  );
                } catch {}
                requests.push({
                  form: member.form,
                  partOfSpeech: member.partOfSpeech!,
                  ...(existing ? { entryId: existing.id } : {}),
                  ...(upgrade ? { upgrade } : {}),
                });
              }
            }
            const accept = (details: WordDetails) => {
              const request = requests.find(
                (item) =>
                  normalizeWord(item.form) === normalizeWord(details.french),
              )!;
              entry.word!.familyPreviews.push({
                french: request.form,
                partOfSpeech: details.partOfSpeech,
                ...(request.entryId ? { entryId: request.entryId } : {}),
                details: rawWordDetailsSchema.parse(details),
              });
            };
            if (requests.length > 1)
              await generatedFamilyBatch(requests, provider, call, accept);
            else if (requests.length === 1)
              accept(
                requests[0].upgrade
                  ? await upgradeCore(
                      requests[0].upgrade,
                      provider,
                      undefined,
                      call,
                    )
                  : await generatedCore(
                      requests[0].form,
                      requests[0].partOfSpeech,
                      provider,
                      undefined,
                      call,
                    ),
              );
          } else if (target) {
            const existing = await findFamilyEntry(
              target.form,
              target.partOfSpeech!,
            );
            if (
              existing?.partOfSpeech &&
              existing.partOfSpeech !== target.partOfSpeech
            )
              throw new Error(`Catégorie incompatible : ${target.form}.`);
            let details: WordDetails | undefined;
            details = cachedCore(target.form, target.partOfSpeech!);
            if (
              existing?.detailsJson &&
              (await contentMetadata(existing.id))?.cardContentVersion ===
                CARD_CONTENT_VERSION
            )
              try {
                details ||= validateCore(JSON.parse(existing.detailsJson));
              } catch {}
            if (!details && provider === "manual" && !response) {
              let upgrade: ReturnType<typeof coreUpgradePlan>;
              try {
                upgrade = coreUpgradePlan(
                  JSON.parse(existing?.detailsJson || "null"),
                );
              } catch {}
              prompt = upgrade
                ? coreUpgradePrompt(upgrade)
                : cardPrompt(target.form, target.partOfSpeech);
            } else {
              let upgrade: ReturnType<typeof coreUpgradePlan>;
              try {
                upgrade = coreUpgradePlan(
                  JSON.parse(existing?.detailsJson || "null"),
                );
              } catch {}
              details ||= upgrade
                ? await upgradeCore(upgrade, provider, response, call)
                : await generatedCore(
                    target.form,
                    target.partOfSpeech,
                    provider,
                    response,
                    call,
                  );
              entry.word.familyPreviews.push({
                french: target.form,
                partOfSpeech: target.partOfSpeech!,
                ...(existing ? { entryId: existing.id } : {}),
                details: rawWordDetailsSchema.parse(details),
              });
            }
          }
          if (
            !prompt &&
            familyTargets(entry.word).every((member) =>
              entry.word!.familyPreviews.some(
                (preview) =>
                  normalizeWord(preview.french) ===
                    normalizeWord(member.form) &&
                  preview.partOfSpeech === member.partOfSpeech,
              ),
            )
          ) {
            entry.word = validateComplete({
              ...entry.word,
              familyCards: [
                {
                  french: entry.word.french,
                  partOfSpeech: entry.word.partOfSpeech,
                },
                ...entry.word.familyPreviews.map((p) => ({
                  french: p.french,
                  partOfSpeech: p.partOfSpeech,
                })),
              ],
            });
            if (entry.id)
              await refreshSavedCard(
                entry.id,
                entry.word,
                entry.originalJson!,
                entry.revision!,
              );
            entry.state = "done";
            meta.cursor++;
          }
        }
      }
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "Fiche invalide.";
    if (entry) entry.error = message;
    const cancelled =
      error instanceof Error &&
      (error.name === "AbortError" || /annul[ée]|abort|cancel/i.test(message));
    if (meta.mode === "update" && provider !== "manual" && !cancelled) {
      entry.state = "failed";
      meta.cursor++;
    } else {
      meta.elapsedMs = (meta.elapsedMs || 0) + Date.now() - startedAt;
      await db.practiceSession.update({
        where: { id: jobId },
        data: {
          status: "paused",
          questionsJson: JSON.stringify(queue),
          metaJson: JSON.stringify({ ...meta, leaseUntil: undefined }),
        },
      });
      throw new Error(`${message} Les fiches déjà préparées sont conservées.`);
    }
  }
  meta.elapsedMs = (meta.elapsedMs || 0) + Date.now() - startedAt;
  const next = await db.practiceSession.update({
    where: { id: jobId },
    data: {
      status: meta.cursor >= queue.length ? "complete" : "paused",
      questionsJson: JSON.stringify(queue),
      metaJson: JSON.stringify({ ...meta, provider, leaseUntil: undefined }),
    },
  });
  return jobView(next, prompt);
}
