"use client";

import { useState } from "react";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ControlButton from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import {
  DurationIcon,
  HidePanelIcon,
  HintIcon,
  SequenceIcon,
  ShowPanelIcon,
  TaskIcon,
  iconSize,
} from "@/components/ui/icons";
import type { ConversationArrangement } from "./FreeFlowConversation";
import RailSections, { type RailSection } from "./RailSections";
import {
  LessonBrief,
  LessonHead,
  LessonResult,
  LessonThread,
  LessonTips,
  PrepCapsule,
  PrepClock,
  SpeakArea,
} from "./lesson/LessonParts";
import { useSpeakingLesson, type SpeakingTask } from "./lesson/useSpeakingLesson";
import s from "./lesson/Lesson.module.css";

/**
 * A saved speaking lesson (12.8): speaking leads, with the conversation for a dialogue or the
 * recorder for a monologue; the situation, the preparation clock and the advice wait in a rail beside
 * it, in sections that open one at a time. The user saw three arrangements live and chose this one
 * (« Side rail »). On a dialogue whose conversation keeps its own columns, the rail starts folded
 * away (« Rail folds away »); in the conversation's rail arrangement, the lesson's sections join the
 * conversation's rail instead.
 */
export default function SpeakingLessonSession({
  task,
  arrangement = "rail",
}: {
  task: SpeakingTask;
  arrangement?: ConversationArrangement;
}) {
  const lesson = useSpeakingLesson(task);
  const shared = lesson.isInteractive && arrangement === "rail";
  const [railOpen, setRailOpen] = useState(!lesson.isInteractive);
  const hasPrep = task.prepMinutes > 0;

  const sections: RailSection[] = [
    { id: "brief", title: "Consigne", icon: TaskIcon, body: <LessonBrief lesson={lesson} heading={false} /> },
    ...(hasPrep ? [{ id: "prep", title: "Préparation", icon: DurationIcon, body: <PrepClock lesson={lesson} /> }] : []),
    // A dialogue's conversation has its own plan and tips in the coach.
    ...(task.responseStructure?.length && !lesson.isInteractive
      ? [{ id: "thread", title: "Le fil de votre réponse", icon: SequenceIcon, body: <LessonThread lesson={lesson} />, count: task.responseStructure.length }]
      : []),
    ...(task.tips.length && !lesson.isInteractive
      ? [{ id: "tips", title: "Conseils", icon: HintIcon, body: <LessonTips lesson={lesson} />, count: task.tips.length }]
      : []),
  ];
  const showRail = !shared && railOpen;

  return formatQuotedNodes(
    <div className={s.lesson} data-page="speaking-lesson">
      <Surface as="header" material="panel" padding="none" tint="speaking" className={`${s.headPanel} ${s.headRow} motion-enter`}>
        <LessonHead lesson={lesson} />
        <span className={s.row}>
          {hasPrep && <PrepCapsule lesson={lesson} />}
          {!shared && (
            <ControlButton
              variant="icon"
              size="row"
              tooltip={railOpen ? "Masquer la consigne et les conseils" : "Afficher la consigne et les conseils"}
              aria-expanded={railOpen}
              aria-controls="lesson-rail"
              onClick={() => setRailOpen((open) => !open)}
            >
              {railOpen ? <HidePanelIcon size={iconSize.md} /> : <ShowPanelIcon size={iconSize.md} />}
            </ControlButton>
          )}
        </span>
      </Surface>

      <div className={s.railGrid} data-rail={showRail ? "open" : "closed"}>
        <div className={s.main}>
          {lesson.isInteractive ? (
            // The conversation brings its own panels, so nothing wraps it (no glass inside glass).
            <section className={s.bare}>
              <SpeakArea lesson={lesson} arrangement={arrangement} railSections={shared ? sections : undefined} />
            </section>
          ) : (
            <Surface as="section" material="panel" padding="none" className={s.stagePanel}>
              <div className={s.stageBody}>
                <SpeakArea lesson={lesson} />
              </div>
            </Surface>
          )}
          {lesson.answer.evaluation && (
            <Surface as="section" material="panel" padding="none" className={s.stagePanel}>
              <div className={s.stageBody}>
                <LessonResult lesson={lesson} />
              </div>
            </Surface>
          )}
        </div>
        {showRail && <RailSections id="lesson-rail" sections={sections} initial="brief" label="Consigne et conseils" />}
      </div>
    </div>,
  );
}
