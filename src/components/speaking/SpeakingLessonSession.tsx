"use client";

import { useState, type ReactNode } from "react";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ControlButton from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import type { LucideIcon } from "lucide-react";
import {
  DisclosureIcon,
  DurationIcon,
  HidePanelIcon,
  HintIcon,
  SequenceIcon,
  ShowPanelIcon,
  TaskIcon,
  iconSize,
} from "@/components/ui/icons";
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
import {
  useSpeakingLesson,
  type SpeakingLesson,
  type SpeakingTask,
} from "./lesson/useSpeakingLesson";
import s from "./lesson/Lesson.module.css";

type SectionId = "brief" | "prep" | "thread" | "tips";

/**
 * A saved speaking lesson (12.8): speaking leads, with the conversation for a dialogue or the
 * recorder for a monologue; the situation, the preparation clock and the advice wait in a rail beside
 * it, in sections that open one at a time. The user saw three arrangements live and chose this one
 * (« Side rail »). On a dialogue the conversation brings its own columns, so the rail starts folded
 * away (the user's « Rail folds away ») and the preparation clock moves into the title row.
 */
export default function SpeakingLessonSession({ task }: { task: SpeakingTask }) {
  const lesson = useSpeakingLesson(task);
  const [railOpen, setRailOpen] = useState(!lesson.isInteractive);
  const [section, setSection] = useState<SectionId | null>("brief");
  const hasPrep = task.prepMinutes > 0;
  const toggle = (id: SectionId) => setSection((open) => (open === id ? null : id));

  const sections: Array<{ id: SectionId; title: string; icon: LucideIcon; body: ReactNode; count?: number }> = [
    { id: "brief", title: "Consigne", icon: TaskIcon, body: <LessonBrief lesson={lesson} heading={false} /> },
    ...(hasPrep
      ? [{ id: "prep" as const, title: "Préparation", icon: DurationIcon, body: <PrepClock lesson={lesson} /> }]
      : []),
    ...(task.responseStructure?.length
      ? [{
          id: "thread" as const,
          title: "Le fil de votre réponse",
          icon: SequenceIcon,
          body: <LessonThread lesson={lesson} />,
          count: task.responseStructure.length,
        }]
      : []),
    ...(task.tips.length
      ? [{ id: "tips" as const, title: "Conseils", icon: HintIcon, body: <LessonTips lesson={lesson} />, count: task.tips.length }]
      : []),
  ];

  return formatQuotedNodes(
    <div className={s.lesson} data-page="speaking-lesson">
      <Surface as="header" material="panel" padding="none" tint="speaking" className={`${s.headPanel} ${s.headRow} motion-enter`}>
        <LessonHead lesson={lesson} />
        <span className={s.row}>
          {/* The clock stays in sight: here whenever its own section isn't open. */}
          {hasPrep && !(railOpen && section === "prep") && <PrepCapsule lesson={lesson} />}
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
        </span>
      </Surface>

      <div className={s.railGrid} data-rail={railOpen ? "open" : "closed"}>
        <div className={s.main}>
          <Surface as="section" material="panel" padding="none" className={s.stagePanel}>
            <div className={s.stageBody}>
              <SpeakArea lesson={lesson} />
            </div>
          </Surface>
          {lesson.answer.evaluation && (
            <Surface as="section" material="panel" padding="none" className={s.stagePanel}>
              <div className={s.stageBody}>
                <LessonResult lesson={lesson} />
              </div>
            </Surface>
          )}
        </div>
        {railOpen && (
          <Surface
            as="aside"
            id="lesson-rail"
            material="panel"
            padding="none"
            className={`${s.rail} motion-enter`}
            aria-label="Consigne et conseils"
          >
            {sections.map(({ id, title, icon: Icon, body, count }) => (
              <section key={id} className={s.railSection}>
                <SurfaceButton
                  className={s.sectionToggle}
                  aria-expanded={section === id}
                  aria-controls={section === id ? `lesson-section-${id}` : undefined}
                  onClick={() => toggle(id)}
                >
                  <span className={s.sectionIcon} aria-hidden="true">
                    <Icon size={iconSize.md} />
                  </span>
                  <span className={s.sectionName}>{title}</span>
                  {count !== undefined && <span className={s.sectionCount} aria-hidden="true">{count}</span>}
                  <DisclosureIcon size={iconSize.md} aria-hidden="true" className={s.sectionChevron} />
                </SurfaceButton>
                {section === id && (
                  <div id={`lesson-section-${id}`} className={`${s.sectionBody} motion-unfold`}>
                    {body}
                  </div>
                )}
              </section>
            ))}
          </Surface>
        )}
      </div>
    </div>,
  );
}
