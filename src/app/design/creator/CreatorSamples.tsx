"use client";

/*
 * 12.1 samples, labelled as such: two directions for « Créer une séance ». Real shared components,
 * Écoute filled in (the other competences change the colour and names only). Nothing is created.
 *   A · One sheet: no steps, the source leads, each setting is a row that unfolds.
 *   B · One question at a time: answered questions shrink into a trail at the top.
 */
import { useState, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  AiIcon,
  BackIcon,
  ContinueIcon,
  DepthDetailedIcon,
  DepthFastIcon,
  DisclosureIcon,
  DurationIcon,
  EditIcon,
  ExamIcon,
  FormatIcon,
  LearningIcon,
  LevelIcon,
  LinkIcon,
  QuestionsIcon,
  SelectedIcon,
  SourceIcon,
  TopicFreeIcon,
  KeywordIcon,
  iconSize,
} from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import Chip from "@/components/ui/Chip";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import FilePicker from "@/components/ui/FilePicker";
import PageWash from "@/components/ui/PageWash";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import StepStage from "@/components/ui/StepStage";
import Tabs from "@/components/ui/Tabs";
import TextArea from "@/components/ui/TextArea";
import TextField from "@/components/ui/TextField";
import t from "@/components/ui/Type.module.css";
import { describeSource } from "@/components/lesson-creator/SourceField";
import { skills, type SkillId } from "@/lib/skill-appearance";
import s from "./samples.module.css";

type Skill = "listening" | "reading" | "writing" | "speaking";
const skillList: Skill[] = ["listening", "reading", "writing", "speaking"];
const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
const themes = ["services publics et démarches", "logement et voisinage", "travail et formation", "santé et bien-être", "mobilité et transports"];

type Draft = {
  skill: Skill;
  origin: "ai" | "document";
  value: string;
  file: File | null;
  exam: "tcf" | "tef" | "general";
  scope: "short" | "full";
  level: string;
  theme: string;
  depth: "auto" | "compact" | "full";
};
const start: Draft = { skill: "listening", origin: "ai", value: "", file: null, exam: "tcf", scope: "short", level: "B1", theme: "", depth: "auto" };

const examNames = { tcf: "TCF Canada", tef: "TEF Canada", general: "Français général" };
const depthNames = { auto: "Adaptée au document", compact: "Rapide · 5 questions", full: "Approfondie · 15 questions" };

function facts(d: Draft) {
  const full = d.origin === "ai" && d.scope === "full";
  const questions = d.origin === "ai" ? (full ? (d.exam === "tef" ? 40 : 39) : 12) : d.depth === "compact" ? 5 : d.depth === "full" ? 15 : null;
  const minutes = d.origin === "ai" ? (full ? (d.exam === "tef" ? 40 : 35) : 15) : null;
  const format = d.origin === "ai" ? (full ? "Examen complet" : "Série courte") : "Votre document";
  return { full, questions, minutes, format, level: full ? "Niveaux progressifs" : d.level };
}

/** One option: a bordered row with its mark, name over hint, and a circle that holds a check once chosen. */
function Option({ icon: Icon, name, hint, selected, onClick, mark }: { icon?: LucideIcon; name: string; hint?: string; selected: boolean; onClick: () => void; mark?: ReactNode }) {
  return (
    <SurfaceButton className={`${s.option} motion-lift`} aria-pressed={selected} onClick={onClick}>
      <span className={s.optionMark}>{mark ?? (Icon && <Icon size={iconSize.md} aria-hidden="true" />)}</span>
      <span className={s.optionText}>
        <span className={s.optionName}>{name}</span>
        {hint && <span className={s.optionHint}>{hint}</span>}
      </span>
      <span className={s.indicator} aria-hidden="true">
        {selected && <SelectedIcon size={iconSize.lg} />}
      </span>
    </SurfaceButton>
  );
}

function SourceBox({ d, set }: { d: Draft; set: (p: Partial<Draft>) => void }) {
  return (
    <div className={`${s.sourceBox} motion-fade-in`}>
      <TextArea
        label={d.file ? "Transcription · facultative" : "Lien, texte ou fichier audio"}
        rows={4}
        value={d.value}
        onChange={(e) => set({ value: e.target.value })}
        placeholder="Collez un lien (RFI, article, YouTube) ou un texte français."
      />
      <div className={s.sourceFoot}>
        <span className={s.sourceStatus} role="status">
          <LinkIcon size={iconSize.sm} aria-hidden="true" />
          {describeSource(d.value, d.file)}
        </span>
        <FilePicker file={d.file} onFile={(file) => set({ file })} accept=".mp3,.wav,.m4a" label="Joindre un audio" changeLabel="Changer de fichier" inputLabel="Fichier audio" size="row" />
      </div>
    </div>
  );
}

function OriginChoice({ d, set }: { d: Draft; set: (p: Partial<Draft>) => void }) {
  return (
    <div className={s.origins} role="group" aria-label="Point de départ">
      <Option icon={AiIcon} name="Créé pour vous" hint="Des audios variés au format de l’examen" selected={d.origin === "ai"} onClick={() => set({ origin: "ai" })} />
      <Option icon={SourceIcon} name="Votre document" hint="Un lien RFI, un article, YouTube, un audio ou un texte" selected={d.origin === "document"} onClick={() => set({ origin: "document" })} />
    </div>
  );
}

function ExamChoice({ d, set }: { d: Draft; set: (p: Partial<Draft>) => void }) {
  return (
    <div className={s.options} role="group" aria-label="Parcours">
      <Option icon={ExamIcon} name="TCF Canada" hint="39 QCM · 35 min · compréhension progressive" selected={d.exam === "tcf"} onClick={() => set({ exam: "tcf" })} />
      <Option icon={ExamIcon} name="TEF Canada" hint="40 QCM · 40 min · annonces, conversations, chroniques" selected={d.exam === "tef"} onClick={() => set({ exam: "tef" })} />
      <Option icon={LearningIcon} name="Français général" hint="Questions adaptées au document, sans format d’examen" selected={d.exam === "general"} onClick={() => set({ exam: "general", origin: "document" })} />
    </div>
  );
}

function ScopeChoice({ d, set }: { d: Draft; set: (p: Partial<Draft>) => void }) {
  return (
    <div className={`${s.options} ${s.two}`} role="group" aria-label="Format">
      <Option icon={QuestionsIcon} name="Série courte" hint="12 questions · 15 min · audios variés" selected={d.scope === "short"} onClick={() => set({ scope: "short" })} />
      <Option icon={ExamIcon} name="Examen complet" hint={`${d.exam === "tef" ? 40 : 39} questions · ${d.exam === "tef" ? 40 : 35} min · niveaux progressifs`} selected={d.scope === "full"} onClick={() => set({ scope: "full" })} />
    </div>
  );
}

function LevelChoice({ d, set }: { d: Draft; set: (p: Partial<Draft>) => void }) {
  return (
    <div className={s.chips} role="group" aria-label="Niveau">
      {levels.map((value) => (
        <Chip key={value} selected={d.level === value} onClick={() => set({ level: value })}>
          {value}
        </Chip>
      ))}
    </div>
  );
}

function ThemeChoice({ d, set }: { d: Draft; set: (p: Partial<Draft>) => void }) {
  return (
    <div className={s.stack}>
      <div className={s.chips} role="group" aria-label="Thème">
        <Chip selected={!d.theme} icon={<TopicFreeIcon size={iconSize.sm} aria-hidden="true" />} onClick={() => set({ theme: "" })}>
          Surprise
        </Chip>
        {themes.map((item) => (
          <Chip key={item} selected={d.theme === item} onClick={() => set({ theme: item })}>
            {item}
          </Chip>
        ))}
      </div>
      <div className={s.themeRow}>
        <TextField label="Votre thème" value={d.theme} onChange={(e) => set({ theme: e.target.value })} placeholder="Ex. demander un changement d’horaire au travail…" />
        <ControlButton variant="secondary" size="row" icon={<AiIcon size={iconSize.md} />}>
          Proposer
        </ControlButton>
      </div>
    </div>
  );
}

function DepthChoice({ d, set }: { d: Draft; set: (p: Partial<Draft>) => void }) {
  return (
    <div className={s.chips} role="group" aria-label="Questions">
      <Chip selected={d.depth === "auto"} icon={<DurationIcon size={iconSize.sm} aria-hidden="true" />} onClick={() => set({ depth: "auto" })}>
        Adaptée au document
      </Chip>
      <Chip selected={d.depth === "compact"} icon={<DepthFastIcon size={iconSize.sm} aria-hidden="true" />} onClick={() => set({ depth: "compact" })}>
        Rapide · jusqu’à 5
      </Chip>
      <Chip selected={d.depth === "full"} icon={<DepthDetailedIcon size={iconSize.sm} aria-hidden="true" />} onClick={() => set({ depth: "full" })}>
        Approfondie · jusqu’à 15
      </Chip>
    </div>
  );
}

/** The foot: the session summed up, and its one action in the competence's colour. */
function Launch({ d, label, onClick, back }: { d: Draft; label: string; onClick: () => void; back?: ReactNode }) {
  const f = facts(d);
  return (
    <div className={s.launch}>
      <span className={s.summary} aria-live="polite">
        <SkillMark skill={d.skill} size="md" />
        <span className={s.summaryText}>
          <span className={s.summaryName}>
            {skills[d.skill].shortLabel} · {f.format}
          </span>
          <span className={s.summaryMarks}>
            <span>
              <ExamIcon size={iconSize.sm} aria-hidden="true" />
              {examNames[d.exam]}
            </span>
            <span>
              <LevelIcon size={iconSize.sm} aria-hidden="true" />
              {f.level}
            </span>
            {f.questions && (
              <span>
                <QuestionsIcon size={iconSize.sm} aria-hidden="true" />
                {d.origin === "document" ? "jusqu’à " : ""}
                {f.questions} questions
              </span>
            )}
            {f.minutes && (
              <span>
                <DurationIcon size={iconSize.sm} aria-hidden="true" />
                {f.minutes} min
              </span>
            )}
          </span>
        </span>
      </span>
      <span className={s.launchActions}>
        {back}
        <ControlButton variant="secondary" tinted size="row" icon={<ContinueIcon size={iconSize.md} />} onClick={onClick}>
          {label}
        </ControlButton>
      </span>
    </div>
  );
}

function SkillTabs({ d, set }: { d: Draft; set: (p: Partial<Draft>) => void }) {
  return (
    <Tabs<Skill>
      label="Compétence"
      fill
      value={d.skill}
      onChange={(skill) => set({ skill })}
      items={skillList.map((id) => ({ id, label: skills[id].shortLabel, ariaLabel: skills[id].label, icon: <SkillMark skill={id} size="sm" /> }))}
    />
  );
}

/* ---------- A · One sheet, folding rows ---------- */

type RowId = "exam" | "scope" | "level" | "theme" | "depth";

function SheetA({ d, set, onCreate }: { d: Draft; set: (p: Partial<Draft>) => void; onCreate: () => void }) {
  const [openRow, setOpenRow] = useState<RowId | null>("scope");
  const f = facts(d);
  const rows: { id: RowId; icon: LucideIcon; name: string; value: string; body: ReactNode; hidden?: boolean }[] = [
    { id: "exam", icon: ExamIcon, name: "Parcours", value: examNames[d.exam], body: <ExamChoice d={d} set={set} /> },
    { id: "scope", icon: FormatIcon, name: "Format", value: f.format === "Votre document" ? "" : `${f.format} · ${f.questions} questions`, body: <ScopeChoice d={d} set={set} />, hidden: d.origin !== "ai" || d.exam === "general" },
    { id: "level", icon: LevelIcon, name: "Niveau", value: f.level, body: f.full ? <span className={t.meta}>Comme à l’examen : plusieurs niveaux et des thèmes variés.</span> : <LevelChoice d={d} set={set} /> },
    { id: "theme", icon: KeywordIcon, name: "Thème", value: d.theme || "Surprise", body: <ThemeChoice d={d} set={set} />, hidden: d.origin !== "ai" || f.full },
    { id: "depth", icon: QuestionsIcon, name: "Questions", value: depthNames[d.depth], body: <DepthChoice d={d} set={set} />, hidden: d.origin !== "document" },
  ];
  return {
    body: (
      <div className={s.sheet}>
        <SkillTabs d={d} set={set} />
        <section className={s.lead} aria-label="Point de départ">
          <span className={t.label}>Partir de</span>
          <OriginChoice d={d} set={set} />
          {d.origin === "document" && <SourceBox d={d} set={set} />}
        </section>
        <section className={s.rows} aria-label="Réglages">
          {rows
            .filter((row) => !row.hidden)
            .map((row) => {
              const open = openRow === row.id;
              const Icon = row.icon;
              return (
                <div key={row.id} className={s.row} data-open={open || undefined}>
                  <SurfaceButton className={s.rowHead} aria-expanded={open} onClick={() => setOpenRow(open ? null : row.id)}>
                    <Icon size={iconSize.md} aria-hidden="true" className={s.rowIcon} />
                    <span className={s.rowName}>{row.name}</span>
                    <span className={s.rowValue}>{!open && row.value}</span>
                    <DisclosureIcon size={iconSize.md} aria-hidden="true" className={s.rowChevron} />
                  </SurfaceButton>
                  {open && <div className={`${s.rowBody} motion-unfold`}>{row.body}</div>}
                </div>
              );
            })}
        </section>
      </div>
    ),
    actions: <Launch d={d} label="Créer la séance" onClick={onCreate} />,
  };
}

/* ---------- B · One question at a time ---------- */

type QuestionId = "skill" | "origin" | "source" | "exam" | "scope" | "level" | "theme" | "depth" | "recap";

function questionsFor(d: Draft): QuestionId[] {
  const f = facts(d);
  const list: QuestionId[] = ["skill", "origin"];
  if (d.origin === "document") list.push("source");
  list.push("exam");
  if (d.origin === "ai" && d.exam !== "general") list.push("scope");
  if (!f.full) list.push("level");
  if (d.origin === "ai" && !f.full) list.push("theme");
  if (d.origin === "document") list.push("depth");
  list.push("recap");
  return list;
}

function GuideB({ d, set, onCreate }: { d: Draft; set: (p: Partial<Draft>) => void; onCreate: () => void }) {
  const [current, setCurrent] = useState<QuestionId>("skill");
  const [dir, setDir] = useState<"forward" | "back">("forward");
  const list = questionsFor(d);
  const index = Math.max(0, list.indexOf(current));
  const f = facts(d);
  const go = (to: QuestionId) => {
    setDir(list.indexOf(to) < index ? "back" : "forward");
    setCurrent(to);
  };
  const next = () => go(list[Math.min(index + 1, list.length - 1)]);
  // A single choice moves on by itself; the learner sees it chosen first.
  const pick = (patch: Partial<Draft>) => {
    set(patch);
    const after = questionsFor({ ...d, ...patch });
    const at = after.indexOf(current);
    setDir("forward");
    setTimeout(() => setCurrent(after[Math.min(at + 1, after.length - 1)]), 220);
  };
  const answers: Record<QuestionId, string> = {
    skill: skills[d.skill].shortLabel,
    origin: d.origin === "ai" ? "Créé pour vous" : "Votre document",
    source: d.file ? d.file.name : d.value ? describeSource(d.value, null) : "",
    exam: examNames[d.exam],
    scope: f.format,
    level: d.level,
    theme: d.theme || "Surprise",
    depth: depthNames[d.depth],
    recap: "",
  };
  const icons: Partial<Record<QuestionId, LucideIcon>> = { origin: d.origin === "ai" ? AiIcon : SourceIcon, source: LinkIcon, exam: ExamIcon, scope: FormatIcon, level: LevelIcon, theme: KeywordIcon, depth: QuestionsIcon };
  const titles: Record<QuestionId, string> = {
    skill: "Que voulez-vous travailler ?",
    origin: "D’où part la séance ?",
    source: "Votre document",
    exam: "Pour quel parcours ?",
    scope: "Quel format ?",
    level: "Quel niveau visez-vous ?",
    theme: "Un thème en tête ?",
    depth: "Combien de questions ?",
    recap: "Votre séance est prête à créer",
  };
  const done = list.slice(0, index);
  const body = (
    <div className={s.guide}>
      {(
        <ol className={s.trail} aria-label="Vos réponses">
          {done.map((id) => {
            const Icon = icons[id];
            return (
              <li key={id}>
                <Chip icon={id === "skill" ? <SkillMark skill={d.skill} size="sm" /> : Icon ? <Icon size={iconSize.sm} aria-hidden="true" /> : undefined} aria-label={`Modifier : ${titles[id]} ${answers[id]}`} onClick={() => go(id)}>
                  {answers[id] || titles[id]}
                </Chip>
              </li>
            );
          })}
        </ol>
      )}
      <StepStage stepKey={current} direction={dir}>
      <section className={s.question} aria-labelledby={`sample-question-${current}`}>
        <span className={t.meta}>
          Question {Math.min(index + 1, list.length - 1)} sur {list.length - 1}
        </span>
        <h3 id={`sample-question-${current}`} className={s.questionTitle}>
          {titles[current]}
        </h3>
        {current === "skill" && (
          <div className={`${s.options} ${s.two}`} role="group" aria-label="Compétence">
            {skillList.map((id) => (
              <Option key={id} mark={<SkillMark skill={id} size="md" />} name={skills[id].shortLabel} hint={skills[id].label} selected={d.skill === id} onClick={() => pick({ skill: id })} />
            ))}
          </div>
        )}
        {current === "origin" && (
          <div className={s.origins} role="group" aria-label="Point de départ">
            <Option icon={AiIcon} name="Créé pour vous" hint="Des audios variés au format de l’examen" selected={d.origin === "ai"} onClick={() => pick({ origin: "ai" })} />
            <Option icon={SourceIcon} name="Votre document" hint="Un lien RFI, un article, YouTube, un audio ou un texte" selected={d.origin === "document"} onClick={() => pick({ origin: "document" })} />
          </div>
        )}
        {current === "source" && <SourceBox d={d} set={set} />}
        {current === "exam" && <ExamChoice d={d} set={pick} />}
        {current === "scope" && <ScopeChoice d={d} set={pick} />}
        {current === "level" && <LevelChoice d={d} set={pick} />}
        {current === "theme" && <ThemeChoice d={d} set={set} />}
        {current === "depth" && <DepthChoice d={d} set={pick} />}
        {current === "recap" && (
          <ul className={s.recap}>
            {list.slice(0, -1).map((id) => {
              const Icon = icons[id];
              return (
                <li key={id}>
                  {id === "skill" ? <SkillMark skill={d.skill} size="sm" /> : Icon && <Icon size={iconSize.md} aria-hidden="true" className={s.rowIcon} />}
                  <span className={s.rowName}>{titles[id].replace(/ \?$/, "")}</span>
                  <span className={s.rowValue}>{answers[id]}</span>
                  <ControlButton variant="icon" size="inline" tooltip={`Modifier : ${titles[id]}`} onClick={() => go(id)}>
                    <EditIcon size={iconSize.sm} />
                  </ControlButton>
                </li>
              );
            })}
          </ul>
        )}
      </section>
      </StepStage>
    </div>
  );
  const back =
    index > 0 ? (
      <ControlButton variant="quiet" size="row" icon={<BackIcon size={iconSize.md} />} onClick={() => go(list[index - 1])}>
        Retour
      </ControlButton>
    ) : null;
  return {
    body,
    actions: <Launch d={d} back={back} label={current === "recap" ? "Créer la séance" : "Continuer"} onClick={current === "recap" ? onCreate : next} />,
  };
}

export default function CreatorSamples({ start: initial }: { start: "a" | "b" }) {
  const [version, setVersion] = useState<"a" | "b">(initial);
  const [open, setOpen] = useState(true);
  const [d, setD] = useState<Draft>(start);
  const [made, setMade] = useState(false);
  const set = (patch: Partial<Draft>) => setD((prev) => ({ ...prev, ...patch }));
  const onCreate = () => setMade(true);
  const sheetA = SheetA({ d, set, onCreate });
  const guideB = GuideB({ d, set, onCreate });
  const view = version === "a" ? sheetA : guideB;
  const SkillIcon = skillIcons[d.skill as SkillId];
  return (
    <main className={s.page}>
      <PageWash skill={d.skill} />
      <section className={s.intro}>
        <h1 className={t.pageTitle}>Échantillons · Créer une séance</h1>
        <p className={t.body}>Deux directions pour choisir. Écoute est remplie ; les autres compétences ne changent que la couleur et les noms. Rien n’est créé.</p>
        <Tabs<"a" | "b">
          label="Direction"
          value={version}
          onChange={(next) => {
            setVersion(next);
            setOpen(true);
            setMade(false);
          }}
          items={[
            { id: "a", label: "A · Une feuille" },
            { id: "b", label: "B · Une question à la fois" },
          ]}
        />
        <ControlButton variant="secondary" size="row" icon={<SkillIcon size={iconSize.md} />} onClick={() => setOpen(true)}>
          Ouvrir l’échantillon
        </ControlButton>
      </section>
      <Dialog
        key={version}
        open={open}
        size="large"
        title="Créer une séance"
        description={version === "a" ? "Échantillon A · une feuille · rien n’est créé" : "Échantillon B · une question à la fois · rien n’est créé"}
        closeButton
        scrollBody
        onClose={() => setOpen(false)}
        actions={view.actions}
        className={`${s.dialog} ${version === "b" ? s.steady : ""} ${s[`tone_${d.skill}`]}`}
      >
        <div className={s.toned}>
          {view.body}
          {made && (
            <p className={`${s.made} motion-fade-in`} role="status">
              Échantillon : dans l’application, la séance se crée ici et s’ouvre aussitôt.
            </p>
          )}
        </div>
      </Dialog>
    </main>
  );
}
