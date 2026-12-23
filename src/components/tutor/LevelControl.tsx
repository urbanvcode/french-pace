// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { LevelIcon, iconSize } from "@/components/ui/icons";
import Popover from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Toggle from "@/components/ui/Toggle";
import { welcome } from "@/lib/help-content";
import { CEFR_LEVELS, TUTOR_DEPTHS, type TutorDepth } from "@/lib/tutor/prompt";
import s from "./TutorPage.module.css";

const LEVEL_KEY = "frenchprep:tutor-level";
const FRENCH_KEY = "frenchprep:tutor-immersion";
const DEPTH_KEY = "frenchprep:tutor-depth";

/** The level and French-only choices, saved in the browser under the keys the old tutor used, so a learner keeps theirs. */
export function useLevelSettings() {
  const [level, setLevelState] = useState("B1");
  const [frenchOnly, setFrenchOnlyState] = useState(true);
  const [depth, setDepthState] = useState<TutorDepth>("normal");
  useEffect(() => {
    try {
      const saved = localStorage.getItem(LEVEL_KEY);
      if (saved && (CEFR_LEVELS as readonly string[]).includes(saved)) setLevelState(saved);
      setFrenchOnlyState(localStorage.getItem(FRENCH_KEY) !== "false");
      const savedDepth = localStorage.getItem(DEPTH_KEY);
      if (savedDepth && (TUTOR_DEPTHS as readonly string[]).includes(savedDepth)) setDepthState(savedDepth as TutorDepth);
    } catch {
      // The defaults stand.
    }
  }, []);
  const store = (key: string, value: string) => {
    try {
      localStorage.setItem(key, value);
    } catch {
      // Applies to this visit only.
    }
  };
  return {
    level,
    frenchOnly,
    depth,
    setDepth(next: TutorDepth) {
      setDepthState(next);
      store(DEPTH_KEY, next);
    },
    setLevel(next: string) {
      setLevelState(next);
      store(LEVEL_KEY, next);
    },
    setFrenchOnly(next: boolean) {
      setFrenchOnlyState(next);
      store(FRENCH_KEY, String(next));
    },
  };
}

/** Level and French-only, in one small control beside the length of the answers. */
export default function LevelControl({
  level,
  onLevel,
  frenchOnly,
  onFrenchOnly,
}: {
  level: string;
  onLevel: (next: string) => void;
  frenchOnly: boolean;
  onFrenchOnly: (next: boolean) => void;
}) {
  return (
    <Popover
      label="Niveau et langue"
      align="start"
      trigger={(props) => (
        <ControlButton {...props} variant="quiet" size="comfortable" icon={<LevelIcon size={iconSize.md} />} data-level-control className={s.depthButton} aria-label={`Niveau : ${level}${frenchOnly ? ", français uniquement" : ""}`}>
          {level}
          {frenchOnly ? " · FR" : ""}
        </ControlButton>
      )}
    >
      <div className={s.levelPopover}>
        <h3>Votre niveau</h3>
        <div className={s.levels} role="group" aria-label="Niveau">
          {CEFR_LEVELS.map((name, index) => (
            <SurfaceButton key={name} aria-pressed={name === level} aria-label={name} onClick={() => onLevel(name)}>
              <b>{name}</b>
              <small>{welcome.levelNotes.fr[index]}</small>
            </SurfaceButton>
          ))}
        </div>
        <Toggle
          layout="row"
          label="Français uniquement"
          hint="Le tuteur répond toujours en français."
          checked={frenchOnly}
          onChange={(event) => onFrenchOnly(event.target.checked)}
        />
      </div>
    </Popover>
  );
}
