"use client";

import { useState } from "react";
import { formatQuotedNodes } from "@/components/ui/QuotedText";
import ControlButton from "@/components/ui/ControlButton";
import StageBar from "@/components/ui/StageBar";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import {
  ContinueIcon,
  DisclosureIcon,
  HintIcon,
  RecordIcon,
  ReportIcon,
  iconSize,
} from "@/components/ui/icons";
import {
  LessonAdvice,
  LessonBrief,
  LessonHead,
  LessonResult,
  PrepClock,
  SessionDone,
  SpeakArea,
} from "./lesson/LessonParts";
import {
  useSpeakingLesson,
  type SpeakingLesson,
  type SpeakingTask,
} from "./lesson/useSpeakingLesson";
import s from "./lesson/Lesson.module.css";

export type SpeakingLessonLayout = "stages" | "rail" | "column";

/**
 * A saved speaking lesson (12.8): read the situation, prepare against the clock, speak (a conversation
 * for a dialogue, the recorder for a monologue), then the end of the session. The user asked to see
 * three arrangements of the same parts before choosing one; `layout` picks it.
 */
export default function SpeakingLessonSession({
  task,
  layout = "stages",
}: {
  task: SpeakingTask;
  layout?: SpeakingLessonLayout;
}) {
  const lesson = useSpeakingLesson(task);
  return formatQuotedNodes(
    <div className={s.lesson} data-layout={layout} data-page="speaking-lesson">
      {layout === "rail" ? (
        <RailLayout lesson={lesson} />
      ) : layout === "column" ? (
        <ColumnLayout lesson={lesson} />
      ) : (
        <StagesLayout lesson={lesson} />
      )}
    </div>,
  );
}

type StageId = "brief" | "prep" | "speak" | "result";

/** « Stages, one at a time »: the stage bar leads, one stage fills the panel. */
function StagesLayout({ lesson }: { lesson: SpeakingLesson }) {
  const [view, setView] = useState<StageId>("brief");
  const [visited, setVisited] = useState<StageId[]>(["brief"]);
  const hasPrep = lesson.task.prepMinutes > 0;
  const finished = lesson.isInteractive ? lesson.speak.ended : Boolean(lesson.answer.evaluation);
  const open = (id: StageId) => {
    setView(id);
    setVisited((list) => (list.includes(id) ? list : [...list, id]));
  };
  const order: StageId[] = hasPrep ? ["brief", "prep", "speak", "result"] : ["brief", "speak", "result"];
  const after = (id: StageId) => order[order.indexOf(id) + 1];
  const stages = [
    { id: "brief", label: "Consigne", done: visited.includes(after("brief")) },
    ...(hasPrep
      ? [{ id: "prep", label: "Préparation", done: visited.includes("speak") }]
      : []),
    { id: "speak", label: "Prise de parole", done: finished },
    { id: "result", label: "Bilan", disabled: !finished },
  ];

  return (
    <>
      <Surface as="header" material="panel" padding="none" tint="speaking" className={`${s.headPanel} motion-enter`}>
        <LessonHead lesson={lesson} />
      </Surface>
      <StageBar
        stages={stages}
        current={view}
        onSelect={(id) => open(id as StageId)}
        label="Étapes de la leçon"
      />

      <Surface as="section" material="panel" padding="none" className={s.stagePanel} hidden={view !== "brief"}>
        <div key="brief" className={`${s.stageBody} motion-step-forward`}>
          <LessonBrief lesson={lesson} />
          <div className={s.stageFoot}>
            <ControlButton
              variant="primary"
              size="comfortable"
              icon={hasPrep ? <ContinueIcon size={iconSize.md} /> : <RecordIcon size={iconSize.md} />}
              onClick={() => open(after("brief"))}
            >
              {hasPrep ? "Préparer ma réponse" : "Prendre la parole"}
            </ControlButton>
          </div>
        </div>
      </Surface>

      {hasPrep && (
        <Surface as="section" material="panel" padding="none" className={s.stagePanel} hidden={view !== "prep"}>
          <div className={`${s.stageBody} ${s.prepStage}`}>
            <PrepClock lesson={lesson} />
            <LessonAdvice lesson={lesson} />
            <div className={s.stageFoot}>
              <ControlButton
                variant="primary"
                size="comfortable"
                icon={<RecordIcon size={iconSize.md} />}
                onClick={() => open("speak")}
              >
                Prendre la parole
              </ControlButton>
            </div>
          </div>
        </Surface>
      )}

      {/* The speaking stage stays mounted once opened, so a conversation or a recording survives a look back. */}
      {visited.includes("speak") && (
        <Surface as="section" material="panel" padding="none" className={s.stagePanel} hidden={view !== "speak"}>
          <div className={s.stageBody}>
            <SpeakArea lesson={lesson} showResultHere={false} />
            {finished && (
              <div className={s.stageFoot}>
                <ControlButton
                  variant="primary"
                  size="comfortable"
                  icon={<ReportIcon size={iconSize.md} />}
                  onClick={() => open("result")}
                >
                  Voir le bilan
                </ControlButton>
              </div>
            )}
          </div>
        </Surface>
      )}

      {view === "result" && (
        <Surface as="section" material="panel" padding="none" className={s.stagePanel}>
          <div className={`${s.stageBody} motion-step-forward`}>
            {lesson.isInteractive ? <SessionDone lesson={lesson} /> : <LessonResult lesson={lesson} />}
          </div>
        </Surface>
      )}
    </>
  );
}

/** « Stage with a side rail »: speaking leads; the situation, the clock and the advice wait beside it. */
function RailLayout({ lesson }: { lesson: SpeakingLesson }) {
  return (
    <>
      <Surface as="header" material="panel" padding="none" tint="speaking" className={`${s.headPanel} motion-enter`}>
        <LessonHead lesson={lesson} />
      </Surface>
      <div className={s.railGrid}>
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
        <Surface as="aside" material="panel" padding="none" className={`${s.rail} motion-enter`}>
          <section className={s.railSection}>
            <h2 className={t.label}>Consigne</h2>
            <LessonBrief lesson={lesson} heading={false} />
          </section>
          {lesson.task.prepMinutes > 0 && (
            <section className={s.railSection}>
              <h2 className={t.label}>Préparation</h2>
              <PrepClock lesson={lesson} />
            </section>
          )}
          <section className={s.railSection}>
            <LessonAdvice lesson={lesson} />
          </section>
        </Surface>
      </div>
    </>
  );
}

/** « One calm column »: the situation and a slim clock as the head, speaking below, one scroll. */
function ColumnLayout({ lesson }: { lesson: SpeakingLesson }) {
  const [adviceOpen, setAdviceOpen] = useState(false);
  const hasAdvice = lesson.task.tips.length > 0 || Boolean(lesson.task.responseStructure?.length);
  return (
    <div className={s.column}>
      <Surface as="header" material="panel" padding="none" tint="speaking" className={`${s.headPanel} ${s.columnHead} motion-enter`}>
        <LessonHead lesson={lesson} />
        <LessonBrief lesson={lesson} heading={false} />
        <div className={s.columnTools}>
          {lesson.task.prepMinutes > 0 && <PrepClock lesson={lesson} look="capsule" />}
          {hasAdvice && (
            <ControlButton
              variant="quiet"
              size="row"
              icon={<HintIcon size={iconSize.md} />}
              aria-expanded={adviceOpen}
              aria-controls="lesson-advice"
              onClick={() => setAdviceOpen((value) => !value)}
            >
              Le fil et les conseils
              <DisclosureIcon size={iconSize.sm} aria-hidden="true" className={adviceOpen ? s.turned : s.turn} />
            </ControlButton>
          )}
        </div>
        {adviceOpen && (
          <div id="lesson-advice" className={`${s.columnAdvice} motion-unfold`}>
            <LessonAdvice lesson={lesson} />
          </div>
        )}
      </Surface>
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
  );
}
