"use client";

import { forwardRef } from "react";
import ControlButton from "@/components/ui/ControlButton";
import FloatingLayer from "@/components/ui/FloatingLayer";
import { AiIcon, iconSize } from "@/components/ui/icons";
import { openTutor } from "@/lib/tutor/open";
import s from "./TutorPage.module.css";

/**
 * The way into the tutor when no screen has asked for it. Only this file knows its look and place:
 * it calls `openTutor` like every other sender, so it can be replaced on its own.
 */
const TutorLauncher = forwardRef<HTMLButtonElement>(function TutorLauncher(_props, ref) {
  return (
    <FloatingLayer>
      <div className={s.launcher} data-tutor-launcher data-floating-piece>
        <ControlButton
          ref={ref}
          size="row"
          variant="primary"
          icon={<AiIcon size={iconSize.md} />}
          onClick={() => openTutor()}
        >
          Demander au tuteur
        </ControlButton>
      </div>
    </FloatingLayer>
  );
});
export default TutorLauncher;
