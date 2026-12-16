// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * The one place that names our Lottie files. Lottie is for generating, queue, voice and a few
 * finished moments only (PLAN 7a). `LottieMark` reads from here, and GenerationSparkles and
 * VoiceOrb are thin wrappers around it, so a new animation lands by changing a path below.
 *
 * The files name design tokens instead of colours (`--aura-*`), so they must be loaded through
 * `applyLottiePalette`; `LottieMark` does that and paints again when the theme or accent changes.
 *
 * `still` is the frame shown under reduced motion (and while paused): one that reads as a finished
 * picture. `once` animations play a single time and rest on their last picture.
 */
export const animations = {
  generating: { path: "/animations/ai-fusion.json", still: 60, once: false },
  queue: { path: "/animations/queue-perles.json", still: 60, once: false },
  voice: { path: "/animations/speaking-onde.json", still: 60, once: false },
  listening: { path: "/animations/listening-onde.json", still: 60, once: false },
  correct: { path: "/animations/correct-eclosion.json", still: 60, once: true },
  results: { path: "/animations/results-eclat.json", still: 60, once: true },
  ready: { path: "/animations/ready-goutte.json", still: 60, once: true },
  tutor: { path: "/animations/tutor-bulle.json", still: 60, once: true },
} as const;

export type AnimationName = keyof typeof animations;

/** Below this width, in px, Fusion's merging shapes turn to a blob (user's decision, 2026-11-05). */
export const FUSION_MIN_SIZE = 40;

/**
 * The generating mark is Fusion from 40 px up and Perles below, so one place decides it and call
 * sites just ask for "generating". Every other name is returned unchanged.
 */
export function animationForSize(name: AnimationName, width: number): AnimationName {
  return name === "generating" && width < FUSION_MIN_SIZE ? "queue" : name;
}

/**
 * Reduced motion, from the system or from Réglages (`data-reduced-motion` on the page). Every
 * Lottie mark asks here, and `REDUCED_MOTION_WATCH` is what to watch so a change made while a mark
 * is running stops it at once. The CSS marks stop on the same two signals in motion.css.
 */
export const REDUCED_MOTION_WATCH = {
  query: "(prefers-reduced-motion: reduce)",
  attribute: "data-reduced-motion",
} as const;

/**
 * Lottie draws a frame on every display frame (60 times a second or more) unless told to draw only
 * the file's own frames. Ours are authored at 30 a second, so this draws exactly those and no
 * in-between ones: the same animation for half the work. Set it to true to go back.
 */
export const LOTTIE_SUBFRAME = false;

export const motionReduced = () =>
  window.matchMedia(REDUCED_MOTION_WATCH.query).matches ||
  document.documentElement.dataset.reducedMotion === "true";
