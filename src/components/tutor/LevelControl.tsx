// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import { OptionsIcon, iconSize } from "@/components/ui/icons";
import Popover from "@/components/ui/Popover";
import Toggle from "@/components/ui/Toggle";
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

/** Level and French-only, in one small control. */
export default function LevelControl({
  level,
  onLevel,
  frenchOnly,
  onFrenchOnly,
  compact = false,
}: {
  compact?: boolean;
  level: string;
  onLevel: (next: string) => void;
  frenchOnly: boolean;
  onFrenchOnly: (next: boolean) => void;
}) {
  return (
    <Popover
      label="Niveau et langue"
      trigger={(props) => (
        <ControlButton
          {...props}
          size="row"
          icon={<OptionsIcon size={iconSize.md} />}
          data-level-control
          className={s.levelButton}
        >
          {level}
          {frenchOnly && !compact ? " · Français" : ""}
        </ControlButton>
      )}
    >
      <div className={s.levelPopover}>
        <ChipRow label="Niveau">
          {CEFR_LEVELS.map((name) => (
            <Chip key={name} selected={name === level} onClick={() => onLevel(name)}>
              {name}
            </Chip>
          ))}
        </ChipRow>
        <Toggle
          label="Français uniquement"
          hint="Le tuteur répond toujours en français."
          checked={frenchOnly}
          onChange={(event) => onFrenchOnly(event.target.checked)}
        />
      </div>
    </Popover>
  );
}
