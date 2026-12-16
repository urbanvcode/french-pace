// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ElevenLabsClient } from "@elevenlabs/elevenlabs-js";
import { appVoiceProvider } from "./app-voice-provider";
import { elevenLabsProvider } from "./elevenlabs-provider";
import type { AudioProvider, AudioProviderId } from "./types";

const providers: Record<
  AudioProviderId,
  (client?: ElevenLabsClient) => AudioProvider
> = {
  elevenlabs: (client) => elevenLabsProvider(client),
  "local-natural": () => appVoiceProvider("local-natural"),
  "local-design": () => appVoiceProvider("local-design"),
  standard: () => appVoiceProvider("standard"),
};

/**
 * The provider a choice or a saved version names. Making one opens nothing and spends nothing;
 * only its own methods do any work, and only `synthesizeBlock` can cost anything.
 */
export function audioProvider(
  id: string,
  options: { client?: ElevenLabsClient } = {},
): AudioProvider {
  if (!Object.hasOwn(providers, id)) throw new Error("Moteur audio inconnu.");
  return providers[id as AudioProviderId](options.client);
}
