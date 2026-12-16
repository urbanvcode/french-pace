// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { allowedElevenVoice } from "./elevenlabs-voice-policy";
import type { ElevenLabAccount } from "./audio-lab-elevenlabs";
type Voice = NonNullable<ElevenLabAccount["voices"]>[number];
const tested = [
  "ucMmKRQbfDEYyb2IIGax",
  "jfEwztGDkpbpy89xeku6",
  "Qrl71rx6Yg8RvyPYRGCQ",
];
export type VoiceCastMemory = {
  /** Voices the same people already have: earlier versions of this activity, then the same
   * day's other activities. A person keeps theirs unless the learner picks another. */
  kept?: Record<string, string>;
  /** Voices used in recent recordings, newest first. The automatic pick takes a voice not in
   * this list first, then the one heard longest ago, so the ear meets new voices in turn. */
  recent?: string[];
};
/** Prefer the user-approved comparison cast; role fit chooses among those voices.
 * Explicit choices are retained. Library voices are never called 'tested' merely
 * because their provider labels or descriptions look suitable. */
export function activityVoiceCast(
  speakers: { id: string; gender: string; role?: string }[],
  voices: Voice[],
  current: Record<string, string>,
  goals: { speakerId: string; personality: string; intention: string }[] = [],
  seed = "",
  memory: VoiceCastMemory = {},
) {
  voices = voices.filter(allowedElevenVoice);
  const kept = memory.kept || {},
    recent = memory.recent || [];
  const cast: Record<string, string> = {},
    used = new Set<string>();
  const fits = (speaker: { gender: string }, id: string | undefined) =>
    voices.find(
      (v) => v.id === id && v.language === "fr" && v.gender === speaker.gender && !used.has(v.id),
    );
  // A voice already chosen (by the learner, or earlier in this window) stays; a returning person
  // keeps theirs. These go first, so no automatic pick can take a voice someone keeps.
  for (const pass of [current, kept])
    for (const speaker of speakers) {
      if (cast[speaker.id]) continue;
      const voice = fits(speaker, pass[speaker.id]);
      if (voice) {
        cast[speaker.id] = voice.id;
        used.add(voice.id);
      }
    }
  // Position in the recent list: a voice never heard recently ranks above every recent one,
  // and among recent ones the one heard longest ago comes first.
  const freshness = (id: string) => {
    const index = recent.indexOf(id);
    return index < 0 ? Infinity : index;
  };
  for (const speaker of speakers) {
    if (cast[speaker.id]) continue;
    const goal = goals.find((goal) => goal.speakerId === speaker.id);
    const role = `${speaker.role || ""} ${goal?.personality || ""} ${goal?.intention || ""}`;
    const narrative =
      /annonce|narrat|présentat|journalist|guide|enseign|professeur/i.test(
        role,
      );
    const target = narrative
      ? tested[2]
      : speaker.gender === "female"
        ? tested[0]
        : tested[1];
    const options = voices.filter(
      (v) =>
        v.language === "fr" && v.gender === speaker.gender && !used.has(v.id),
    );
    const score = (v: Voice) => {
      if (!seed)
        return (tested.includes(v.id) ? 10 : 0) + (v.id === target ? 2 : 0);
      let hash = 2166136261;
      for (const char of `${seed}:${speaker.id}:${v.id}`)
        hash = Math.imul(hash ^ char.charCodeAt(0), 16777619);
      const variety = (hash >>> 0) / 4294967296;
      const native = /fran[cç]ais|france|paris|standard|native/i.test(
        v.accent || "",
      );
      const roleFit =
        narrative &&
        /narrat|story|conte|guide|present|profess/i.test(v.name);
      return variety * 5 + (native ? 1 : 0) + (roleFit ? 1.5 : 0);
    };
    const selected = [...options].sort(
      (a, b) =>
        freshness(b.id) - freshness(a.id) || score(b) - score(a),
    )[0];
    if (selected) {
      cast[speaker.id] = selected.id;
      used.add(selected.id);
    }
  }
  return cast;
}
