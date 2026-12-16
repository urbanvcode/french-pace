// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Runs a real audio job in its own process and kills that process the moment the fake service
 * has replied to block 3, before the app has saved anything of that reply. Used by
 * tests/audio-resumable-blocks.test.ts; `sentFile` survives to say what was paid for.
 */
import { appendFileSync } from "node:fs";
import {
  startActivityAudio,
  waitForActivityAudioJobs,
} from "../../src/lib/server/activity-audio-versions";
import { fakeVoice, resumeExercise } from "./audio-resume";

const [attemptId, id, sentFile] = process.argv.slice(2);
const fake = fakeVoice({
  onBlock(block) {
    appendFileSync(sentFile, `${block}\n`);
    if (block === 3) process.exit(9);
  },
});
void (async () => {
  await startActivityAudio(attemptId, resumeExercise, id, fake.client);
  await waitForActivityAudioJobs();
  // Reaching this line means the crash above never happened.
  process.exit(0);
})();
