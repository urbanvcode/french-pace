import { allowedElevenVoice } from "../elevenlabs-voice-policy";
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import type { ElevenLabs } from "@elevenlabs/elevenlabs-js";
import { localApiKey } from "./local-api-keys";
import {
  elevenDialogue,
  elevenLabConfigSchema,
  type ElevenLabAccount,
  type ElevenLabConfig,
  type ElevenLabQuote,
} from "../audio-lab-elevenlabs";
import type { LabRun, LabScenario, LabVoice } from "../audio-lab";

export async function elevenClient() {
  const apiKey = await localApiKey("ELEVENLABS_API_KEY");
  if (!apiKey) throw new Error("Connectez ElevenLabs dans l’atelier audio.");
  return new ElevenLabsClient({ apiKey, maxRetries: 0, timeoutInSeconds: 180 });
}
// Never forward SDK request/response objects or raw provider errors to the browser.
export function elevenError(error: unknown) {
  const status = (error as { statusCode?: number })?.statusCode;
  if (status === 401)
    return new Error("Clé ElevenLabs refusée. Vérifiez la clé enregistrée.");
  if (status === 403)
    return new Error(
      "Accès ElevenLabs refusé. Vérifiez Text to Speech, Voices (Read), Models et User.",
    );
  if (status === 429)
    return new Error(
      "ElevenLabs a limité la demande ou les crédits sont insuffisants. Aucun nouvel essai automatique.",
    );
  return new Error(
    "ElevenLabs n’a pas terminé la demande. Consultez votre historique avant de relancer : aucun nouvel essai payant automatique.",
  );
}
function modelRate(model: ElevenLabs.Model) {
  const rate = model.modelRates?.characterCostMultiplier;
  const discount = model.modelRates?.costDiscountMultiplier ?? 1;
  return typeof rate === "number" &&
    Number.isFinite(rate * discount) &&
    rate > 0 &&
    discount > 0
    ? rate * discount
    : undefined;
}
export async function elevenAccount(
  client?: ElevenLabsClient,
): Promise<ElevenLabAccount> {
  if (!client && !(await localApiKey("ELEVENLABS_API_KEY")))
    return { configured: false };
  try {
    client ??= await elevenClient();
    const [subscription, models] = await Promise.all([
      client.user.subscription.get(),
      client.models.list(),
    ]);
    const voices: ElevenLabs.Voice[] = [];
    let nextPageToken: string | undefined;
    for (let page = 0; page < 10; page++) {
      const result = await client.voices.search({
        pageSize: 100,
        nextPageToken,
      });
      voices.push(...result.voices);
      if (!result.hasMore || !result.nextPageToken) break;
      nextPageToken = result.nextPageToken;
    }
    // Read-only recommendations verified in the connected voice catalogue. No library writes.
    for (const id of ["ucMmKRQbfDEYyb2IIGax", "jfEwztGDkpbpy89xeku6"]) {
      if (!voices.some((voice) => voice.voiceId === id)) {
        try {
          voices.push(await client.voices.get(id));
        } catch {
          /* Not accessible to this account. */
        }
      }
    }
    return {
      configured: true,
      remaining: Math.max(
        0,
        subscription.characterLimit - subscription.characterCount,
      ),
      models: models
        .filter(
          (model) =>
            model.canDoTextToSpeech &&
            model.languages?.some((language) => language.languageId === "fr"),
        )
        .map((model) => ({
          id: model.modelId,
          name: model.name || model.modelId,
          rate: modelRate(model),
        })),
      voices: voices.filter((voice) => allowedElevenVoice({ name: voice.name || "" })).map((voice) => ({
        id: voice.voiceId,
        name: voice.name || voice.voiceId,
        gender: voice.labels?.gender || "",
        language: voice.labels?.language || "",
        accent: voice.labels?.accent || "",
        preview:
          voice.verifiedLanguages?.find(
            (item) => item.language === "fr" && item.previewUrl,
          )?.previewUrl || voice.previewUrl,
      })),
    };
  } catch (error) {
    throw elevenError(error);
  }
}
export async function quoteEleven(
  scenario: LabScenario,
  input: ElevenLabConfig,
  client?: ElevenLabsClient,
  accountSnapshot?: ElevenLabAccount,
) {
  const config = elevenLabConfigSchema.parse(input);
  const dialogue = elevenDialogue(scenario, config);
  const account = accountSnapshot ?? (await elevenAccount(client));
  if (!account.configured)
    throw new Error("Connectez ElevenLabs avant cet essai.");
  const model = account.models?.find((model) => model.id === config.modelId);
  if (!model)
    throw new Error(
      "Eleven v4 en français n’est pas disponible sur ce compte. Aucun autre modèle n’a été substitué.",
    );
  if (model.rate === undefined)
    throw new Error(
      "Le tarif du modèle est indisponible. La génération payante reste bloquée.",
    );
  const cast: Record<string, LabVoice> = {};
  for (const speaker of scenario.speakers) {
    let voice = account.voices?.find(
      (voice) => voice.id === config.voices[speaker.id],
    );
    if (!voice) {
      try {
        const selected = await (client || (await elevenClient())).voices.get(
          config.voices[speaker.id],
        );
        voice = {
          id: selected.voiceId,
          name: selected.name || selected.voiceId,
          language: selected.labels?.language || "",
          gender: selected.labels?.gender || "",
          accent: selected.labels?.accent || "",
        };
      } catch {
        throw new Error(
          `Ajoutez la voix choisie pour ${speaker.name} à votre compte ElevenLabs, puis actualisez. Aucun audio n’a été généré.`,
        );
      }
    }
    if (!voice)
      throw new Error(`Voix de ${speaker.name} inaccessible sur ce compte.`);
    if (!allowedElevenVoice(voice)) throw new Error("La voix Gaëlle est exclue. Choisissez une autre voix ElevenLabs.");
    if (voice.language !== "fr")
      throw new Error(`Choisissez une voix française pour ${speaker.name}.`);
    if (voice.gender && voice.gender !== speaker.gender)
      throw new Error(
        `Le genre de la voix ne correspond pas à ${speaker.name}.`,
      );
    cast[speaker.id] = {
      id: voice.id,
      name: voice.name,
      gender: speaker.gender,
      engine: "elevenlabs",
    };
  }
  const estimatedCredits = Math.ceil(dialogue.characters * model.rate);
  if (estimatedCredits > config.maxCredits)
    throw new Error(
      `Estimation : ${estimatedCredits} crédits, au-delà de votre plafond de ${config.maxCredits}.`,
    );
  if (estimatedCredits > account.remaining!)
    throw new Error("Crédits ElevenLabs insuffisants pour cet essai.");
  return {
    config,
    cast,
    quote: {
      ...dialogue,
      estimatedCredits,
      remaining: account.remaining!,
    } satisfies ElevenLabQuote,
  };
}
export function decodeElevenAudio(
  scenario: LabScenario,
  config: ElevenLabConfig,
  data: ElevenLabs.AudioWithTimestampsAndVoiceSegmentsResponseModel,
) {
  const pcm = Buffer.from(data.audioBase64, "base64");
  if (pcm.length < 2400 || pcm.length % 2 || pcm.length > 48000 * 600)
    throw new Error(
      "Audio ElevenLabs invalide ; le résultat reçu est conservé pour diagnostic.",
    );
  const duration = pcm.length / 48000;
  const segments: NonNullable<LabRun["audio"]>["segments"] = scenario.turns.map(
    (turn, index) => {
      const parts = data.voiceSegments.filter(
        (part) => part.dialogueInputIndex === index,
      );
      const start = Math.min(...parts.map((part) => part.startTimeSeconds));
      const end = Math.max(...parts.map((part) => part.endTimeSeconds));
      if (
        !parts.length ||
        parts.some(
          (part) =>
            part.voiceId !== config.voices[turn.speakerId] ||
            !Number.isFinite(part.startTimeSeconds) ||
            !Number.isFinite(part.endTimeSeconds) ||
            part.startTimeSeconds < 0 ||
            part.endTimeSeconds <= part.startTimeSeconds,
        ) ||
        end > duration + 0.12 ||
        (index > 0 &&
          start <
            Math.max(
              ...data.voiceSegments
                .filter((part) => part.dialogueInputIndex === index - 1)
                .map((part) => part.endTimeSeconds),
            ) -
              0.05)
      )
        throw new Error(
          "Repères de dialogue ElevenLabs invalides ; le résultat reçu est conservé. Aucun nouvel essai payant automatique.",
        );
      return {
        turnIndex: index,
        speakerId: turn.speakerId,
        start,
        end: Math.min(end, duration),
      };
    },
  );
  return { pcm, duration, segments };
}
