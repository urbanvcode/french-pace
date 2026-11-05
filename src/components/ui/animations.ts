/**
 * The one place that names our Lottie files. Lottie is for generating, queue and voice moments only
 * (PLAN 7a). GenerationSparkles, GeneratingState and VoiceOrb read from here, so a new animation
 * lands by changing a path below.
 *
 * `still` is the frame shown under reduced motion: pick one that reads as a finished picture.
 *
 * The current files are stock, and new ones are being designed separately. When they land, also
 * remove the framing that only suits the stock art: `.sparkles[data-variant="task"]` (mask, blend
 * mode, negative inset) and `.animation` in WordQueuePanel.module.css, and `.orb` (mask, scale) in
 * GlobalAudioControl.module.css. `tests/animation-map.test.ts` checks every path exists.
 */
export const animations = {
  generating: { path: "/animations/generation-gradient.json", still: 60 },
  queue: { path: "/animations/queue-loading.json", still: 60 },
  voice: { path: "/animations/voice-orb.json", still: 60 },
} as const;

export type AnimationName = keyof typeof animations;
