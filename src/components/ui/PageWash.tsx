// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties } from "react";
import { skillColors, type SkillId } from "@/lib/skill-appearance";

/**
 * The still wash of colour behind a page whose panels are Surface material="panel". Put one at the
 * top of a screen. With no props it is the flag wash, for screens with no one skill. With `skill`
 * it is that competence's colour, softly washed so text keeps its contrast. A tab or feature with
 * an identity of its own sets --wash-a, --wash-b and --wash-c through `style`.
 *
 * The app-wide setting « Verre et voile de couleur » hides it and turns the panels into white cards,
 * so a screen needs no code for that. Nothing in it moves while idle (see swellWash for the one
 * moment that does). `contained` keeps it inside its parent, for design samples only.
 */
export default function PageWash({
  skill,
  contained = false,
  dispersing = false,
  style,
}: {
  skill?: SkillId;
  contained?: boolean;
  /** Its colours drift apart and fade, once (`--motion-disperse`); the caller then removes it. */
  dispersing?: boolean;
  style?: CSSProperties;
}) {
  return (
    <div
      className="page-wash"
      aria-hidden="true"
      data-skill={skill}
      data-contained={contained || undefined}
      data-dispersing={dispersing || undefined}
      style={skill ? ({ "--wash-a": skillColors[skill], ...style } as CSSProperties) : style}
    >
      <i />
      <i />
      <i />
    </div>
  );
}
