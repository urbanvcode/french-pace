// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import {
  VOICE_DEFAULT_EVENT,
  readVoiceDefault,
  saveVoiceDefault,
  type VoiceDefault,
} from "./audio/premium-flow";

/**
 * The voice a new recording starts on, set in Réglages. It opens as the free voice and only
 * changes when the learner changes it there; the first paint is always the free one so the
 * server and the browser agree.
 */
export function useVoiceDefault() {
  const [value, setValue] = useState<VoiceDefault>("free");
  useEffect(() => {
    setValue(readVoiceDefault());
    const sync = () => setValue(readVoiceDefault());
    window.addEventListener(VOICE_DEFAULT_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(VOICE_DEFAULT_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return [value, saveVoiceDefault] as const;
}
