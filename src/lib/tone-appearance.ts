// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Category tones (9.1c batch 5): the muted hues that tell news rubriques and Daily French
 * situations apart. The values live in src/styles/tokens.css as --tone-*, with a lighter tone in
 * dark mode; a screen names a tone and never writes a colour.
 */
export const tones = ["slate", "sky", "teal", "indigo", "violet", "orchid", "clay", "sand"] as const;
export type Tone = (typeof tones)[number];

export const toneColour = (tone: Tone) => `var(--tone-${tone})`;
