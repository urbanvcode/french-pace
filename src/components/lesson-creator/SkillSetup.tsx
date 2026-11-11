"use client";

/*
 * What every competence's setup is made of (12.1). A setup is a list of questions; the creator
 * shows one at a time and keeps the answered ones as a trail. Each competence has its own setup
 * (ListeningSetup, ReadingSetup, WritingSetup, SpeakingSetup) built from the parts here.
 */
import type { ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AiIcon,
  DepthDetailedIcon,
  DepthFastIcon,
  ExamIcon,
  GeneralCourseIcon,
  HistoryIcon,
  KeywordIcon,
  LevelIcon,
  LoadingIcon,
  QuestionsIcon,
  SelectedIcon,
  SourceIcon,
  TaskIcon,
  TopicFreeIcon,
  iconSize,
} from "@/components/ui/icons";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TextField from "@/components/ui/TextField";
import Toggle from "@/components/ui/Toggle";
import t from "@/components/ui/Type.module.css";
import { ErrorMessage } from "@/components/ui";
import { examLines, examNames, levelList, levelStage, type Exam } from "./catalog";
import { draftForExam, facts, sourceFor, sourceReady, type Draft } from "./draft";
import SourceField, { describeSource } from "./SourceField";
import s from "./LessonCreator.module.css";

export type Question = {
  id: string;
  /** The question, as the step's title. */
  title: string;
  /** Its short name, in the recap. */
  name: string;
  /** The answer so far, in the trail and the recap. */
  answer: string;
  /** A quieter line under the answer in the recap. */
  detail?: string;
  /** What the answer is, as a small mark. */
  mark: ReactNode;
  body: ReactNode;
  /** False while the step can't be left forward, such as an empty source. */
  ready?: boolean;
};

export type ThemeState = {
  recent: string[];
  suggested: string[];
  busy: boolean;
  error: string;
  suggest: () => void;
  remember: (value: string) => void;
};

export type SetupContext = {
  draft: Draft;
  /** Change the draft and stay on this step. */
  set: (patch: Partial<Draft>) => void;
  /** Change the draft and move on: a single choice. */
  pick: (patch: Partial<Draft>) => void;
  /** Replace the draft and move on, for choices that reset others (the course). */
  pickDraft: (draft: Draft) => void;
  file: File | null;
  setFile: (file: File | null) => void;
  /** Link-lesson v2: a document goes through the one field and opens at once. */
  oneField: boolean;
  questionsAlways: boolean;
  fromPlanner: boolean;
  themes: ThemeState;
  busy: boolean;
};

const mark = (Icon: LucideIcon) => <Icon size={iconSize.md} aria-hidden="true" />;

/** One choice: its mark, a name over a quieter hint, and a circle that holds a check once chosen. */
export function Option({
  icon,
  badge,
  name,
  hint,
  selected,
  disabled,
  onClick,
}: {
  icon?: LucideIcon;
  /** A short mark drawn as a badge instead of an icon, such as a level. */
  badge?: ReactNode;
  name: string;
  hint?: string;
  selected: boolean;
  disabled?: boolean;
  onClick: () => void;
}) {
  const Icon = icon;
  return (
    <SurfaceButton className={`${s.option} motion-lift`} aria-pressed={selected} disabled={disabled} onClick={onClick}>
      <span className={badge ? s.badge : s.optionMark} aria-hidden="true">
        {badge ?? (Icon && <Icon size={iconSize.lg} />)}
      </span>
      <span className={s.optionText}>
        <span className={s.optionName}>{name}</span>
        {hint && <span className={s.optionHint}>{hint}</span>}
      </span>
      <span className={s.indicator} aria-hidden="true">
        {selected && <SelectedIcon size={iconSize.lg} className="motion-mark" />}
      </span>
    </SurfaceButton>
  );
}

/** Options as a grid of equal cards: one column, two, or three. */
export function Options({ label, columns = 1, children }: { label: string; columns?: 1 | 2 | 3; children: ReactNode }) {
  return (
    <div role="group" aria-label={label} className={`${s.options} ${columns === 2 ? s.two : columns === 3 ? s.three : ""}`}>
      {children}
    </div>
  );
}

export function examQuestion(ctx: SetupContext): Question {
  const { draft: d } = ctx;
  const choose = (exam: Exam) => ctx.pickDraft(draftForExam(d, exam, ctx.fromPlanner));
  return {
    id: "exam",
    title: "Pour quel parcours ?",
    name: "Parcours",
    answer: examNames[d.exam],
    mark: mark(d.exam === "general" ? GeneralCourseIcon : ExamIcon),
    body: (
      <Options label="Parcours">
        {(["tcf", "tef", "general"] as Exam[]).map((exam) => (
          <Option
            key={exam}
            icon={exam === "general" ? GeneralCourseIcon : ExamIcon}
            name={examNames[exam]}
            hint={examLines[d.skill][exam]}
            selected={d.exam === exam}
            onClick={() => choose(exam)}
          />
        ))}
      </Options>
    ),
  };
}

/** Listening and reading: audios or a text made for you, or the learner's own document. */
export function originQuestion(ctx: SetupContext, made: { name: string; hint: string }): Question {
  const { draft: d } = ctx;
  const ai = d.source === "ai";
  const noMade = d.skill === "listening" && d.exam === "general";
  return {
    id: "origin",
    title: "D’où part la séance ?",
    name: "Point de départ",
    answer: ai ? made.name : "Votre document",
    detail: ai ? made.hint : undefined,
    mark: mark(ai ? AiIcon : SourceIcon),
    body: (
      <Options label="Point de départ" columns={2}>
        <Option
          icon={AiIcon}
          name={made.name}
          hint={noMade ? "Avec un parcours TCF ou TEF" : made.hint}
          selected={ai}
          disabled={noMade}
          onClick={() => ctx.pick({ source: "ai" })}
        />
        <Option
          icon={SourceIcon}
          name="Votre document"
          hint={d.skill === "listening" ? "Un lien RFI ou YouTube, un audio ou un texte" : "Un article, un lien RFI ou un texte collé"}
          selected={!ai}
          onClick={() => ctx.pick({ source: ai ? sourceFor(d.url || d.text, ctx.file) : d.source })}
        />
      </Options>
    ),
  };
}

/** The one field: what it holds decides the kind of source. */
export function sourceQuestion(ctx: SetupContext): Question {
  const { draft: d, file } = ctx;
  const linked = d.source === "rfi" || d.source === "youtube" || d.source === "website";
  const value = linked ? d.url : d.text;
  const change = (next: string) => {
    if (file) return ctx.set({ text: next });
    const source = sourceFor(next, null);
    ctx.set({ source, url: source === "text" ? "" : next.trim(), text: source === "text" ? next : "" });
  };
  const changeFile = (next: File | null) => {
    ctx.setFile(next);
    // A link gives way to the file; a text typed beforehand becomes the file's transcript.
    if (next) ctx.set({ source: "upload", ...(d.source !== "upload" && d.source !== "text" ? { url: "", text: "" } : {}) });
    else ctx.set({ source: sourceFor(d.text, null) });
  };
  return {
    id: "source",
    title: "Votre document",
    name: "Document",
    answer: file ? file.name : value.trim() ? describeSource(value, null) : "À ajouter",
    mark: mark(SourceIcon),
    ready: sourceReady(d, file, ctx.oneField),
    body: (
      <SourceField
        value={value}
        onValue={change}
        file={file}
        onFile={changeFile}
        allowFile={d.skill === "listening" || ctx.oneField}
        title={d.title}
        onTitle={ctx.oneField ? undefined : (title) => ctx.set({ title })}
      />
    ),
  };
}

export function levelQuestion(ctx: SetupContext, title = "Quel niveau visez-vous ?"): Question {
  const { draft: d } = ctx;
  return {
    id: "level",
    title,
    name: "Niveau",
    answer: d.level,
    detail: levelStage(d.level),
    mark: mark(LevelIcon),
    body: (
      <>
        <Options label="Niveau" columns={3}>
          {levelList.map((level) => (
            <Option
              key={level}
              badge={level}
              name={level}
              hint={levelStage(level)}
              selected={d.level === level}
              onClick={() => ctx.pick({ level })}
            />
          ))}
        </Options>
        <span className={t.meta}>Le texte reste accessible, avec un léger défi au-dessus de ce niveau.</span>
      </>
    ),
  };
}

/** An optional theme: a surprise, a frequent one, the AI's suggestions, a recent one, or your own. */
export function themeQuestion(ctx: SetupContext, frequent: string[], title = "Un thème en tête ?"): Question {
  const { draft: d, themes } = ctx;
  const chosen = d.theme.trim();
  const choose = (theme: string) => {
    ctx.set({ theme });
    themes.remember(theme);
  };
  const row = (label: string, items: string[], icon: LucideIcon) =>
    items.length > 0 && (
      <div className={s.themeGroup} role="group" aria-label={label}>
        <span className={s.groupLabel}>
          {mark(icon)}
          {label}
        </span>
        <div className={s.chips}>
          {items.map((item) => (
            <Chip key={item} selected={chosen === item} onClick={() => choose(item)}>
              {item}
            </Chip>
          ))}
        </div>
      </div>
    );
  return {
    id: "theme",
    title,
    name: "Thème",
    answer: chosen || "Surprise",
    detail: chosen ? undefined : "Un sujet original, inventé à chaque création",
    mark: mark(chosen ? KeywordIcon : TopicFreeIcon),
    ready: !chosen || chosen.length >= 2,
    body: (
      <div className={s.stack}>
        <Option
          icon={TopicFreeIcon}
          name="Surprise"
          hint="Sans thème, l’IA invente un sujet original hors des thèmes fréquents."
          selected={!chosen}
          onClick={() => ctx.pick({ theme: "" })}
        />
        <div className={s.themeOwn}>
          <TextField
            label="Votre thème"
            value={d.theme}
            onChange={(event) => ctx.set({ theme: event.target.value })}
            onBlur={(event) => themes.remember(event.target.value)}
            placeholder="Ex. demander un changement d’horaire au travail…"
          />
          <ControlButton
            variant="secondary"
            size="row"
            disabled={themes.busy || ctx.busy}
            icon={themes.busy ? <LoadingIcon size={iconSize.md} className="spin" /> : <AiIcon size={iconSize.md} />}
            onClick={themes.suggest}
          >
            {themes.busy ? "Recherche…" : "Proposer avec l’IA"}
          </ControlButton>
        </div>
        <ErrorMessage message={themes.error} />
        {row("Suggestions de l’IA", themes.suggested, AiIcon)}
        {row("Thèmes fréquents", frequent, KeywordIcon)}
        {row("Sujets récents", themes.recent.slice(0, 5), HistoryIcon)}
      </div>
    ),
  };
}

/** How many questions a document's quiz holds, and whether it has one (older flag only). */
export function depthQuestion(ctx: SetupContext): Question {
  const { draft: d } = ctx;
  const f = facts(d);
  // A link lesson's count is a ceiling: a short source carries fewer questions than asked.
  const ceiling = ctx.questionsAlways && !f.ai;
  const upTo = ceiling ? "jusqu’à " : "";
  const names = { auto: "Adaptée à la durée", compact: "Rapide", full: "Approfondie" };
  const canSkip = !ctx.questionsAlways && !f.ai;
  return {
    id: "depth",
    title: "Combien de questions ?",
    name: "Quiz",
    answer: f.quizOn ? (f.questions ? `${ceiling ? "Jusqu’à " : ""}${f.questions} questions` : "Adaptées au document") : "Sans quiz",
    detail: f.quizOn ? "Preuves dans le document et pièges expliqués" : "Le document reste disponible pour travailler librement",
    mark: mark(QuestionsIcon),
    body: (
      <div className={s.stack}>
        {canSkip && (
          <Toggle
            layout="row"
            label="Analyse et quiz complets"
            hint="Vocabulaire enrichi, connecteurs, QCM chronologiques et pièges expliqués"
            checked={d.quiz}
            onChange={(event) => ctx.set({ quiz: event.target.checked })}
          />
        )}
        {f.quizOn && (
          <Options label="Profondeur du quiz" columns={3}>
            <Option icon={QuestionsIcon} name={names.auto} hint="Selon la longueur du document" selected={d.quizDepth === "auto"} onClick={() => ctx.pick({ quizDepth: "auto" })} />
            <Option icon={DepthFastIcon} name={names.compact} hint={`${upTo}5 questions`} selected={d.quizDepth === "compact"} onClick={() => ctx.pick({ quizDepth: "compact" })} />
            <Option icon={DepthDetailedIcon} name={names.full} hint={`${upTo}15 questions`} selected={d.quizDepth === "full"} onClick={() => ctx.pick({ quizDepth: "full" })} />
          </Options>
        )}
      </div>
    ),
  };
}

/** Writing and speaking with TCF or TEF: one task to practise, or the whole exam. */
export function examFormatQuestion(ctx: SetupContext): Question {
  const { draft: d } = ctx;
  const tasks = d.exam === "tcf" ? 3 : 2;
  return {
    id: "format",
    title: "Une tâche ou l’examen entier ?",
    name: "Format",
    answer: d.examFormat ? "Examen complet" : "Entraînement ciblé",
    detail: d.examFormat ? `${tasks} tâches · toutes les étapes et bilan` : "Une tâche, un niveau et un sujet au choix",
    mark: mark(d.examFormat ? ExamIcon : TaskIcon),
    body: (
      <Options label="Format de la séance" columns={2}>
        <Option icon={TaskIcon} name="Entraînement ciblé" hint="Une tâche, un niveau et un sujet au choix" selected={!d.examFormat} onClick={() => ctx.pick({ examFormat: false })} />
        <Option icon={ExamIcon} name="Examen complet" hint={`${tasks} tâches · toutes les étapes et bilan`} selected={d.examFormat} onClick={() => ctx.pick({ examFormat: true })} />
      </Options>
    ),
  };
}
