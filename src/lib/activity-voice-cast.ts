import { allowedElevenVoice } from "./elevenlabs-voice-policy";
import type { ElevenLabAccount } from "./audio-lab-elevenlabs";
type Voice = NonNullable<ElevenLabAccount["voices"]>[number];
const tested = [
  "ucMmKRQbfDEYyb2IIGax",
  "jfEwztGDkpbpy89xeku6",
  "Qrl71rx6Yg8RvyPYRGCQ",
];
/** Prefer the user-approved comparison cast; role fit chooses among those voices.
 * Explicit choices are retained. Library voices are never called 'tested' merely
 * because their provider labels or descriptions look suitable. */
export function activityVoiceCast(
  speakers: { id: string; gender: string; role?: string }[],
  voices: Voice[],
  current: Record<string, string>,
  goals: { speakerId: string; personality: string; intention: string }[] = [],
  seed = "",
) {
  voices = voices.filter(allowedElevenVoice);
  const cast: Record<string, string> = {},
    used = new Set<string>();
  for (const speaker of speakers) {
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
    const selected =
      options.find((v) => v.id === current[speaker.id]) ||
      [...options].sort((a, b) => {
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
        return score(b) - score(a);
      })[0];
    if (selected) {
      cast[speaker.id] = selected.id;
      used.add(selected.id);
    }
  }
  return cast;
}
