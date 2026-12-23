// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties } from "react";
import { ART } from "./portraits";
import type { LearnerProfile } from "./use-learner-profile";
import { ProfileIcon } from "@/components/ui/icons";

/** What the row opens. The tutor's own window is `openTutor`'s too, from anywhere. */
export type Panel = "sound" | "tutor" | "queue" | "bell" | "mail" | "user";
/** What a window shows: its first page, or one behind it. */
export type View = "main" | "history" | "settings" | "picture";

export const tint = (tone: string) => ({ "--tone": tone }) as CSSProperties;

/** The learner: the picture they chose, else their photo, else a plain mark. */
export function Face({ profile: { art, picture } }: { profile: LearnerProfile }) {
  if (art && ART[art]) return <>{ART[art].draw}</>;
  // A data address the learner chose: there's nothing for the image optimiser to do.
  // eslint-disable-next-line @next/next/no-img-element
  if (picture) return <img src={picture} alt="" />;
  return <ProfileIcon data-plain aria-hidden="true" />;
}
