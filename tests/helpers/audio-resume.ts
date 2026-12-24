// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * A five-block activity and a fake voice service for the resumable-block tests. Every request
 * goes through the real SDK client with a replaced `fetch`: nothing can leave this machine.
 */
import { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { listeningExerciseSchema } from "../../src/lib/schedule/listening-content";
import { listeningExercise } from "../fixtures/listening-activity";
import { pcmFor } from "./audio-golden-render";

const base = listeningExerciseSchema.parse(listeningExercise);

export const BLOCK_COUNT = 5;
const line = (block: number) =>
  `Bloc ${block}. ${"Nous reprenons ce passage avec attention pour bien comprendre le projet. ".repeat(20)}`.trim();

/** Each turn is long enough to be its own paid block; Marc's phone effect is part of the sound. */
export const resumeExercise = {
  ...base,
  speakers: base.speakers.map((speaker) =>
    speaker.id === "marc" ? { ...speaker, channel: "phone" as const } : speaker,
  ),
  turns: Array.from({ length: BLOCK_COUNT }, (_, index) => ({
    speakerId: index % 2 ? "marc" : "lea",
    text: line(index + 1),
  })),
};
export const resumeChoice = {
  provider: "elevenlabs" as const,
  voices: { lea: "femaleFr", marc: "maleFr" },
  maxCredits: 20000,
};
export const CREDITS_PER_BLOCK = 100;

type Behaviour =
  | number
  | "bad-check"
  | "reset"
  | "refused-connection"
  | void;
export type FakeVoiceOptions = {
  remaining?: number;
  /** What block N's request does on its Mth try. Nothing means a good reply. */
  onBlock?: (block: number, attempt: number, linked: boolean) => Behaviour | Promise<Behaviour>;
};

const account = (remaining: number) => ({
  character_limit: remaining,
  character_count: 0,
  tier: "starter",
  max_credit_limit_extension: 0,
  can_extend_character_limit: false,
  allowed_to_extend_character_limit: false,
  voice_slots_used: 2,
  professional_voice_slots_used: 0,
  professional_voice_slots_used_in_workspace: 0,
  voice_limit: 10,
  voice_add_edit_counter: 0,
  professional_voice_limit: 0,
  can_extend_voice_limit: false,
  can_use_instant_voice_cloning: false,
  can_use_professional_voice_cloning: false,
  current_overage: { amount: "0", currency: "usd" },
  status: "active",
  open_invoices: [],
  has_open_invoices: false,
});
const voices = [
  ["femaleFr", "Française", "female"],
  ["maleFr", "Français", "male"],
  ["otherFemaleFr", "Autre Française", "female"],
  ["otherMaleFr", "Autre Français", "male"],
].map(([voice_id, name, gender]) => ({
  voice_id,
  name,
  labels: { gender, language: "fr", accent: "parisian" },
}));

export function fakeVoice(options: FakeVoiceOptions = {}) {
  /** The block number of every paid request sent, repeats included. */
  const sent: number[] = [];
  /** The earlier requests each paid request was linked to, in the order of `sent`. */
  const links: string[][] = [];
  const free: string[] = [];
  let requests = 0;
  const client = new ElevenLabsClient({
    apiKey: "sk_fake_resume",
    maxRetries: 0,
    // The SDK leaves this timer running after a failed fetch; its 240 s default would hold the test file open.
    timeoutInSeconds: 1,
    fetch: async (input, init) => {
      const url = String(input);
      if (url.includes("/text-to-dialogue")) {
        const body = JSON.parse(String(init?.body));
        const rows = body.inputs as { voice_id: string; text: string }[];
        const block = Number(/^Bloc (\d+)\./.exec(rows[0].text)?.[1]);
        sent.push(block);
        links.push(body.previous_request_ids ?? []);
        requests++;
        const attempt = sent.filter((item) => item === block).length;
        const behaviour = await options.onBlock?.(block, attempt, !!body.previous_request_ids);
        if (behaviour === "reset")
          throw Object.assign(new TypeError("fetch failed"), {
            cause: { code: "ECONNRESET" },
          });
        if (behaviour === "refused-connection")
          throw Object.assign(new TypeError("fetch failed"), {
            cause: { code: "ECONNREFUSED" },
          });
        if (typeof behaviour === "number")
          return new Response(
            JSON.stringify({ detail: { message: "private" } }),
            {
              status: behaviour,
              headers: { "Content-Type": "application/json" },
            },
          );
        const spoken = rows.map((row) => row.text).join(" ");
        return Response.json(
          {
            audio_base64: pcmFor(spoken, 48000 * rows.length).toString("base64"),
            voice_segments: rows.map((row, index) => ({
              voice_id: row.voice_id,
              start_time_seconds: index,
              end_time_seconds: index + 0.8,
              character_start_index: 0,
              character_end_index: 1,
              dialogue_input_index: behaviour === "bad-check" ? 99 : index,
            })),
          },
          {
            headers: {
              "request-id": `request-${requests}`,
              "character-cost": String(CREDITS_PER_BLOCK),
            },
          },
        );
      }
      free.push(url);
      if (url.includes("/subscription"))
        return Response.json(account(options.remaining ?? 500000));
      if (url.includes("/models"))
        return Response.json([
          {
            model_id: "eleven_v4",
            name: "Eleven v4",
            can_do_text_to_speech: true,
            languages: [{ language_id: "fr", name: "French" }],
            model_rates: {
              character_cost_multiplier: 1,
              cost_discount_multiplier: 1,
            },
          },
        ]);
      if (url.includes("/v2/voices"))
        return Response.json({
          voices,
          has_more: false,
          total_count: voices.length,
        });
      return new Response("{}", { status: 404 });
    },
  });
  return { client, sent, links, free };
}
