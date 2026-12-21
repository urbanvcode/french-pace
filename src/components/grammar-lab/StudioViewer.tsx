// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { playSound } from "@/lib/sound-effects";
import {
  Suspense,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { useSearchParams } from "next/navigation";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, BookOpen, CheckCheck, CircleHelp, Compass, GitBranch, Headphones, Layers3, MessageCircle, MoveRight, PenLine, Target } from "lucide-react";
import { BackIcon, CloseIcon, ContinueIcon, CorrectIcon, DisclosureIcon, DurationIcon, HintIcon, InfoIcon, LessonIcon, NextIcon, PreviousIcon, RestartIcon, TaskIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import {
  STUDIO_LESSONS,
  STUDIO_PILLARS,
  type StudioGraphic,
  type StudioLesson,
} from "@/lib/grammar-lab/studio-fixtures";
import Sentence, {
  ConceptDisplay,
  MeaningTags,
  clauseStyle,
  conceptColour,
  conceptRoles,
  type ConceptRole,
} from "./LabSentence";
import type { LabSentence } from "@/lib/grammar-lab/schema";
import s from "./StudioViewer.module.css";
import GrammarInteractiveText from "@/components/grammar/GrammarInteractiveText";
import StudioEditor from "./StudioEditor";
import StudioPractice from "./StudioPractice";
import LabWorkspace from "./LabWorkspace";
import ModeSwitch from "@/components/ui/ModeSwitch";
import PageWash from "@/components/ui/PageWash";
import SkillMark from "@/components/ui/SkillMark";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import type { LabHistoryItem } from "@/lib/grammar-lab/history";
import StudioProductionReview from "./StudioProductionReview";
import StudioExamples from "./StudioExamples";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Dialog from "@/components/ui/Dialog";
import { RowMark } from "@/components/ui/SectionHeading";
import { Skeleton } from "@/components/ui/Progress";
import { ErrorMessage } from "@/components/ui";
const TEACHING_ORDER = [-1, 0, 1, 7, 2, 3, 4, 5, 6];

const icons = [
  MessageCircle,
  Layers3,
  Compass,
  GitBranch,
  WarningIcon,
  Headphones,
  PenLine,
  BookOpen,
];
type Draft = {
  slide: number;
  writing: string;
};
const emptyDraft: Draft = {
  slide: -1,
  writing: "",
};
function readDraft(id: string): Draft {
  try {
    const value = JSON.parse(
      localStorage.getItem(`grammar-studio:v1:${id}`) || "null",
    );
    if (
      !value ||
      !Number.isInteger(value.slide) ||
      value.slide < -1 ||
      value.slide > 7
    )
      return emptyDraft;
    return {
      slide: value.slide,
      writing:
        typeof value.writing === "string" ? value.writing.slice(0, 1800) : "",
    };
  } catch {
    return emptyDraft;
  }
}
function Concept({ lesson, id }: { lesson: StudioLesson; id?: string }) {
  if (!id) return null;
  return (
    <span
      className={s.concept}
      style={
        { "--concept": conceptColour(lesson.concepts, id) } as CSSProperties
      }
    >
      <i />
      {lesson.concepts.find((c) => c.id === id)?.label}
    </span>
  );
}
function Example({
  sentence,
  lesson,
}: {
  sentence: LabSentence;
  lesson: StudioLesson;
}) {
  return (
    <div className={s.example}>
      <Sentence sentence={sentence} concepts={lesson.concepts} />
    </div>
  );
}
const WHEN_LABELS = {
  before: "Avant",
  ongoing: "En cours",
  reference: "Repère",
  after: "Après",
} as const;
/** Events on one time axis, the reference moment emphasised. */
function EventsTimeline({
  graphic,
  lesson,
}: {
  graphic: Extract<StudioGraphic, { type: "events" }>;
  lesson: StudioLesson;
}) {
  return (
    <figure className={`${s.graphic} ${s.events}`} aria-label={graphic.title}>
      <div className={s.eventsTrack}>
        {graphic.events.map((event, i) => (
          <div
            key={i}
            className={s.eventStop}
            data-when={event.when}
            style={
              {
                "--concept": event.concept
                  ? conceptColour(lesson.concepts, event.concept)
                  : "var(--grammar)",
              } as CSSProperties
            }
          >
            <small>{WHEN_LABELS[event.when]}</small>
            <span className={s.eventMark} aria-hidden="true" />
            <strong>
              <GrammarInteractiveText text={event.text} />
            </strong>
            <p>{event.label}</p>
          </div>
        ))}
      </div>
      <div className={s.eventsAxis} aria-hidden="true">
        <span>Le temps</span>
        <i />
        <MoveRight size={16} />
      </div>
      <figcaption>
        <GrammarInteractiveText text={graphic.caption} />
      </figcaption>
    </figure>
  );
}
/** Recognition with option feedback, then a self-checked transformation. */
function LessonChecks({ lesson }: { lesson: StudioLesson }) {
  const [choice, setChoice] = useState<number | null>(null);
  const [revealed, setRevealed] = useState(false);
  const { question, options, manipulation } = lesson.practice;
  if (!question || !options.length) return null;
  const picked = choice === null ? null : options[choice];
  return (
    <div className={s.lessonChecks}>
      <section className={s.checkCard} aria-labelledby="studio-recognition">
        <small className={s.checkStep}>1 · Reconnaître</small>
        <h3 id="studio-recognition">
          <GrammarInteractiveText text={question} />
        </h3>
        <div className={s.checkOptions} role="radiogroup">
          {options.map((option, i) => (
            <SurfaceButton
              key={i}
              role="radio"
              aria-checked={choice === i}
              data-state={
                choice === i ? (option.correct ? "correct" : "wrong") : undefined
              }
              onClick={() => {
                if (choice !== i) playSound(option.correct ? "right" : "wrong");
                setChoice(i);
              }}
            >
              <span className={s.checkLetter}>
                {choice === i ? (
                  option.correct ? (
                    <CorrectIcon size={14} />
                  ) : (
                    <CloseIcon size={14} />
                  )
                ) : (
                  String.fromCharCode(65 + i)
                )}
              </span>
              {option.text}
            </SurfaceButton>
          ))}
        </div>
        {picked && (
          <p className={s.checkFeedback} aria-live="polite">
            <strong>{picked.correct ? "Exact." : "Pas tout à fait."}</strong>{" "}
            <GrammarInteractiveText text={picked.feedback} />
          </p>
        )}
      </section>
      {manipulation.prompt && (
        <section className={s.checkCard} aria-labelledby="studio-transform">
          <small className={s.checkStep}>2 · Transformer</small>
          <h3 id="studio-transform">
            <GrammarInteractiveText text={manipulation.prompt} />
          </h3>
          <p className={s.checkSource}>
            <GrammarInteractiveText text={manipulation.before} />
          </p>
          {revealed ? (
            <div className={s.checkAnswer} aria-live="polite">
              <span>Réponse possible</span>
              <strong>
                <GrammarInteractiveText text={manipulation.answers[0]} />
              </strong>
              {manipulation.answers.length > 1 && (
                <small>
                  Aussi accepté :{" "}
                  {manipulation.answers.slice(1).join(" · ")}
                </small>
              )}
              <p>
                <GrammarInteractiveText text={manipulation.explanation} />
              </p>
            </div>
          ) : (
            <SurfaceButton className={s.checkReveal} onClick={() => setRevealed(true)}>
              Faites-le mentalement, puis voyez une réponse
              <ArrowRight size={15} />
            </SurfaceButton>
          )}
        </section>
      )}
    </div>
  );
}
/** Each speaker keeps one avatar style, alternating in order of appearance. */
function speakerIndex(lesson: StudioLesson, speaker: string) {
  return [...new Set(lesson.situation.dialogue.map((line) => line.speaker))].indexOf(speaker);
}
/** « Lina » → L, « Une voyageuse » → V: the initial of the name, not its article. */
function speakerInitial(speaker: string) {
  const name = speaker.trim().replace(/^(?:(?:les|le|la|une|un)\s+|l['’])/i, "");
  return (name.match(/\p{L}/u)?.[0] || "?").toLocaleUpperCase("fr");
}
/** Highlighted sentences of a slide, so its legend names exactly their colours. */
function slideSentences(lesson: StudioLesson, slide: number): LabSentence[] {
  switch (slide) {
    case 0:
      return lesson.situation.dialogue.map((line) => line.sentence);
    case 1:
      return lesson.construction.formulas.map((formula) => formula.example);
    case 2:
      return lesson.signals.items.map((item) => item.example);
    case 3:
      return lesson.contrast.items.map((item) => item.sentence);
    case 4:
      return lesson.traps.items.map((item) => item.after);
    case 5:
      return lesson.usage.items.map((item) => item.sentence);
    default:
      return [];
  }
}
/**
 * What each mark on this screen means: coloured verb forms, underlined clauses
 * and meaning tags. Clicking a notion keeps only it visible.
 */
function SlideLegend({
  lesson,
  sentences,
  roles,
  focus,
  onFocus,
}: {
  lesson: StudioLesson;
  sentences: LabSentence[];
  roles: Map<string, ConceptRole>;
  focus: string | null;
  onFocus: (id: string | null) => void;
}) {
  const used = new Set(
    sentences.flatMap((sentence) => sentence.annotations.map((a) => a.conceptId)),
  );
  const concepts = lesson.concepts.filter((concept) => used.has(concept.id));
  if (!concepts.length) return null;
  const groups = [
    { role: "form", title: "Formes" },
    { role: "clause", title: "Parties de la phrase" },
    { role: "meaning", title: "Sens" },
  ] as const;
  return (
    <div className={s.legend} aria-label="Repères de la phrase">
      {groups.map(({ role, title }) => {
        const items = concepts.filter((c) => (roles.get(c.id) || "form") === role);
        if (!items.length) return null;
        return (
          <div key={role} className={s.legendGroup} role="group" aria-label={title}>
            <span>{title}</span>
            {items.map((concept) => (
              <SurfaceButton
                type="button"
                key={concept.id}
                className={`${s.legendItem} ${focus === concept.id ? s.legendActive : ""}`}
                aria-pressed={focus === concept.id}
                data-role={role}
                data-line={role === "clause" ? clauseStyle(roles, lesson.concepts, concept.id) : undefined}
                title={
                  focus === concept.id
                    ? "Tout réafficher"
                    : "Afficher seulement cette notion"
                }
                onClick={() => onFocus(focus === concept.id ? null : concept.id)}
                style={
                  {
                    "--concept": conceptColour(lesson.concepts, concept.id),
                  } as CSSProperties
                }
              >
                <i aria-hidden="true" />
                {concept.label}
              </SurfaceButton>
            ))}
          </div>
        );
      })}
    </div>
  );
}
/** Lexicon-built paradigms, one table per verb, side by side. */
function ConjugationTables({
  conjugation,
}: {
  conjugation: NonNullable<StudioLesson["construction"]["conjugation"]>;
}) {
  return (
    <section className={s.conjugation} aria-label={conjugation.paradigm}>
      <header>
        <span className={s.sectionLabel}>
          <Layers3 size={15} />
          {conjugation.paradigm}
        </span>
        <small>
          <CheckCheck size={14} aria-hidden="true" />
          Formes vérifiées dans le dictionnaire
        </small>
      </header>
      <div className={s.conjugationTables}>
        {conjugation.tables.map((table) => (
          <div className={s.conjugationCard} key={table.verb}>
          <table>
            <caption>
              <strong>{table.verb}</strong>
              {table.auxiliary && <span>avec {table.auxiliary}</span>}
            </caption>
            <tbody>
              {table.rows.map((row, i) => (
                <tr key={i}>
                  {row.person && <th scope="row">{row.person}</th>}
                  <td>
                    {row.auxiliary && (
                      <span className={s.conjugationAux}>
                        {row.auxiliary}
                        {/[’']$/.test(row.auxiliary) ? "" : " "}
                      </span>
                    )}
                    <ConjugatedForm form={row.form} stem={row.stem} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        ))}
      </div>
      {conjugation.note && (
        <p className={s.conjugationNote}>
          <GrammarInteractiveText text={conjugation.note} />
        </p>
      )}
    </section>
  );
}
function ConjugatedForm({ form, stem }: { form: string; stem: number }) {
  // Agreement marks (·e·s) are what the learner adds, not part of the form.
  const [base, ...marks] = form.split("·");
  const agreement = marks.length ? `·${marks.join("·")}` : "";
  return (
    <span className={s.conjugatedForm}>
      {stem ? (
        <>
          {base.slice(0, stem)}
          <b>{base.slice(stem)}</b>
        </>
      ) : (
        base
      )}
      {agreement && <em>{agreement}</em>}
    </span>
  );
}
function Graphic({
  graphic,
  lesson,
}: {
  graphic: StudioGraphic;
  lesson: StudioLesson;
}) {
  if (graphic.type === "flow" && graphic.layout === "choices") {
    const [start, ...choices] = graphic.nodes;
    return (
      <figure className={s.graphic} aria-label={graphic.title}>
        <div className={s.choiceFlow}>
          <div className={s.choiceStart}>
            <Concept lesson={lesson} id={start.concept} />
            <strong>
              <GrammarInteractiveText text={start.label} />
            </strong>
            <p>
              <GrammarInteractiveText text={start.detail} />
            </p>
          </div>
          <MoveRight className={s.choiceArrow} size={20} aria-hidden="true" />
          <div className={s.choiceOptions}>
            {choices.map((node, i) => (
              <div key={i}>
                <Concept lesson={lesson} id={node.concept} />
                <strong>
                  <GrammarInteractiveText text={node.label} />
                </strong>
                <p>
                  <GrammarInteractiveText text={node.detail} />
                </p>
              </div>
            ))}
          </div>
        </div>
        <figcaption>
          <GrammarInteractiveText text={graphic.caption} />
        </figcaption>
      </figure>
    );
  }
  if (graphic.type === "flow")
    return (
      <figure className={s.graphic} aria-label={graphic.title}>
        <div className={s.studioFlow}>
          {graphic.nodes.map((node, i) => (
            <div key={i}>
              <Concept lesson={lesson} id={node.concept} />
              <strong>
                <GrammarInteractiveText text={node.label} />
              </strong>
              <p>
                <GrammarInteractiveText text={node.detail} />
              </p>
              {i < graphic.nodes.length - 1 && <MoveRight size={18} />}
            </div>
          ))}
        </div>
        <figcaption>
          <GrammarInteractiveText text={graphic.caption} />
        </figcaption>
      </figure>
    );
  if (graphic.type === "events")
    return <EventsTimeline graphic={graphic} lesson={lesson} />;
  if (graphic.type === "timeline")
    return (
      <figure
        className={`${s.graphic} ${s.timeline}`}
        aria-label="La scène et l’événement sur une ligne du temps"
      >
        <div className={s.timelineLabels}>
          <Concept lesson={lesson} id="imparfait" />
          <Concept lesson={lesson} id="passe-compose" />
        </div>
        <div className={s.scene}>
          <span>
            <GrammarInteractiveText text={graphic.background} />
          </span>
          <div className={s.sceneLine}>
            <span />
            <i />
            <span />
          </div>
          <small>La scène est déjà en cours</small>
        </div>
        <div className={s.event}>
          <span className={s.eventDot} />
          <strong>
            <GrammarInteractiveText text={graphic.event} />
          </strong>
          <small>L’événement dans la scène</small>
        </div>
        <div className={s.timeAxis}>
          <span>Avant</span>
          <MoveRight size={18} />
          <span>Après</span>
        </div>
        <figcaption>{graphic.caption}</figcaption>
      </figure>
    );
  if (graphic.type === "replacement")
    return (
      <figure
        className={`${s.graphic} ${s.mapping}`}
        aria-label="Les compléments remplacés par Y et EN"
      >
        <div className={s.mappingHead}>
          <span>Le groupe d’origine</span>
          <span>Ce qui le reprend</span>
        </div>
        {graphic.rows.map((row) => (
          <div
            className={s.mappingRow}
            key={row.concept}
            style={
              {
                "--concept": conceptColour(lesson.concepts, row.concept),
              } as CSSProperties
            }
          >
            <div>
              <small>{row.label}</small>
              <strong>
                <GrammarInteractiveText text={row.source} />
              </strong>
            </div>
            <span className={s.mappingArrow}>
              <ArrowRight size={25} />
            </span>
            <div className={s.pronoun}>
              <strong>{row.target}</strong>
              <small>
                {row.concept === "y"
                  ? "Le lieu reste compris"
                  : "La quantité reste exprimée"}
              </small>
            </div>
          </div>
        ))}
        <figcaption>
          Le complément change de forme. Son sens reste dans la conversation.
        </figcaption>
      </figure>
    );
  return (
    <figure
      className={`${s.graphic} ${s.agreement}`}
      aria-label="Le nom transmet son genre et son nombre à l’adjectif"
    >
      <div className={s.agreementNodes}>
        <div>
          <Concept lesson={lesson} id="nom" />
          <strong>
            <GrammarInteractiveText text={graphic.controller} />
          </strong>
          <span className={s.feature}>{graphic.result}</span>
        </div>
        <div className={s.agreementArrow}>
          <MoveRight size={36} />
          <small>transmet l’accord</small>
        </div>
        <div>
          <Concept lesson={lesson} id="adjectif" />
          <strong>
            {graphic.base}
            <em>{graphic.ending}</em>
          </strong>
          <span className={s.feature}>e · féminin &nbsp; s · pluriel</span>
        </div>
      </div>
      <div className={s.soundNote}>
        <Headphones size={17} />
        <span>
          Ici, <b>noire</b> et <b>noires</b> se prononcent de la même façon.
        </span>
      </div>
      <figcaption>{graphic.caption}</figcaption>
    </figure>
  );
}

function LessonViewer({
  lesson,
  initialSlide,
  headed = true,
  onPractice,
}: {
  lesson: StudioLesson;
  initialSlide?: number;
  /** False in a window that already shows the lesson's title. */
  headed?: boolean;
  onPractice: () => void;
}) {
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [ready, setReady] = useState(false);
  const [storageAvailable, setStorageAvailable] = useState(true);
  const [direction, setDirection] = useState(1);
  const heading = useRef<HTMLHeadingElement>(null);
  const shouldFocus = useRef(false);
  useEffect(() => {
    const stored = readDraft(lesson.id);
    setDraft(
      initialSlide === undefined ? stored : { ...stored, slide: initialSlide },
    );
    setReady(true);
  }, [lesson.id, initialSlide]);
  useEffect(() => {
    if (!ready) return;
    try {
      localStorage.setItem(
        `grammar-studio:v1:${lesson.id}`,
        JSON.stringify(draft),
      );
      setStorageAvailable(true);
    } catch {
      setStorageAvailable(false);
    }
  }, [draft, lesson.id, ready]);
  useEffect(() => {
    if (shouldFocus.current) {
      heading.current?.focus({ preventScroll: true });
      const reduced =
        window.matchMedia("(prefers-reduced-motion: reduce)").matches ||
        document.documentElement.dataset.reducedMotion === "true";
      heading.current?.scrollIntoView({
        block: "nearest",
        behavior: reduced ? "instant" : "smooth",
      });
      shouldFocus.current = false;
    }
  }, [draft.slide]);
  function go(slide: number) {
    if (slide < -1 || slide > 7 || slide === draft.slide) return;
    setDirection(
      TEACHING_ORDER.indexOf(slide) > TEACHING_ORDER.indexOf(draft.slide)
        ? 1
        : -1,
    );
    shouldFocus.current = true;
    setDraft((d) => ({ ...d, slide }));
  }
  const slide = draft.slide,
    position = TEACHING_ORDER.indexOf(slide),
    Icon = slide < 0 ? BookOpen : icons[slide],
    pillar =
      slide < 0 ? { subtitle: "Découvrir la notion" } : STUDIO_PILLARS[slide];
  // Roles are decided over the whole lesson so a notion keeps one look.
  const roles = useMemo(
    () =>
      conceptRoles(
        [0, 1, 2, 3, 4, 5].flatMap((n) => slideSentences(lesson, n)),
        lesson.concepts,
      ),
    [lesson],
  );
  const [focus, setFocus] = useState<{ slide: number; id: string } | null>(null);
  const focusId = focus?.slide === draft.slide ? focus.id : null;
  const titles = [
    lesson.situation.title,
    lesson.construction.title,
    lesson.signals.title,
    lesson.contrast.title,
    lesson.traps.title,
    lesson.usage.title,
    "Faites-en quelque chose à vous.",
    "La règle, dans trois situations.",
  ];
  return (
    <ConceptDisplay.Provider value={{ roles, focus: focusId }}>
    <div
      className={s.viewer}
      data-studio-lesson={lesson.id}
      onKeyDown={(e) => {
        if (
          e.altKey ||
          e.ctrlKey ||
          e.metaKey ||
          e.shiftKey ||
          (e.target as HTMLElement).closest(
            "input, textarea, select, button, a, [contenteditable=true]",
          )
        )
          return;
        if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
          e.preventDefault();
          go(
            TEACHING_ORDER[position + (e.key === "ArrowRight" ? 1 : -1)] ??
              slide,
          );
        }
      }}
    >
      {headed && <div className={s.lessonHeading}>
        <div>
          <span className={s.lessonMeta}>
            <SkillMark skill="grammar" size="sm" />
            <span className={s.metaCategory}>{lesson.category}</span>
            <span className={s.levelTag}>{lesson.level}</span>
            <span className={s.metaItem}>
              <DurationIcon size={iconSize.sm} aria-hidden="true" />
              {lesson.minutes} min
            </span>
          </span>
          <h1>{lesson.title}</h1>
        </div>
        <span className={s.lessonStamp}>
          <Target size={18} />
          <span>
            Une notion.
            <br />
            <b>Sept façons de la comprendre.</b>
          </span>
        </span>
      </div>}
      <nav className={`${s.pillars} material-panel`} aria-label="Sections de la leçon">
        <SurfaceButton
          data-passed={position > 0 || undefined}
          aria-current={slide === -1 ? "step" : undefined}
          onClick={() => go(-1)}
          title="Découvrir la notion"
        >
          <span>Introduction</span>
        </SurfaceButton>
        {TEACHING_ORDER.slice(1).map((index, navPosition) => {
          const p = STUDIO_PILLARS[index];
          return (
            <SurfaceButton
              key={p.label}
              data-passed={navPosition + 1 < position || undefined}
              aria-current={slide === index ? "step" : undefined}
              onClick={() => go(index)}
              title={p.subtitle}
            >
              <small>0{navPosition + 1}</small>
              <span>{p.label}</span>
            </SurfaceButton>
          );
        })}
      </nav>
      <div
        className={`${s.canvas} material-panel ${slide === 0 ? s.situationCanvas : ""}`}
        aria-busy={!ready}
      >
        <div
          key={slide}
          className={`${s.slide} ${direction < 0 ? s.backwards : ""}`}
        >
          <header className={s.slideHeader}>
            <span className={s.sectionLabel}>
              <Icon size={16} />
              {pillar.subtitle}
            </span>
            <h2 ref={heading} tabIndex={-1}>
              {slide < 0 ? lesson.introduction.title : titles[slide]}
            </h2>
          </header>
          <SlideLegend
            lesson={lesson}
            sentences={slideSentences(lesson, slide)}
            roles={roles}
            focus={focusId}
            onFocus={(id) => setFocus(id ? { slide, id } : null)}
          />
          {slide === -1 && (
            <div className={s.introduction}>
              <p className={s.introDefinition}>
                <GrammarInteractiveText text={lesson.introduction.definition} />
              </p>
              <div className={s.introPointers}>
                <span className={s.sectionLabel}>
                  <Target size={15} />
                  Ce que vous allez apprendre
                </span>
                <ol>
                  {lesson.introduction.pointers.map((point, i) => (
                    <li key={point}>
                      <span>0{i + 1}</span>
                      <GrammarInteractiveText text={point} />
                    </li>
                  ))}
                </ol>
              </div>
              {(lesson.introduction.visual || lesson.situation.graphic) && (
                <Graphic
                  graphic={
                    (lesson.introduction.visual || lesson.situation.graphic)!
                  }
                  lesson={lesson}
                />
              )}
              {lesson.introduction.focus ? (
                <section className={s.keyIdeas} aria-label="Idées clés">
                  <span className={s.sectionLabel}>
                    <HintIcon size={15} />
                    {lesson.introduction.focus.length} idées clés
                  </span>
                  <ol>
                    {lesson.introduction.focus.map((id) => {
                      const concept = lesson.concepts.find((c) => c.id === id);
                      if (!concept) return null;
                      return (
                        <li
                          key={id}
                          style={
                            {
                              "--concept": conceptColour(lesson.concepts, id),
                            } as CSSProperties
                          }
                        >
                          <i aria-hidden="true" />
                          <div>
                            <strong>{concept.label}</strong>
                            <p>
                              <GrammarInteractiveText
                                text={concept.description}
                              />
                            </p>
                          </div>
                        </li>
                      );
                    })}
                  </ol>
                </section>
              ) : (
                <div className={s.introConcepts}>
                  {lesson.concepts.map((c) => (
                    <section key={c.id}>
                      <Concept lesson={lesson} id={c.id} />
                      <p>
                        <GrammarInteractiveText text={c.description} />
                      </p>
                    </section>
                  ))}
                </div>
              )}
              {!!lesson.introduction.prerequisites?.length && (
                <div className={s.prerequisites}>
                  <span>À revoir si besoin</span>
                  {lesson.introduction.prerequisites.map((topic) => (
                    <Link
                      key={topic}
                      href={`/grammar?create=1&topic=${encodeURIComponent(topic)}&level=${encodeURIComponent(lesson.level)}`}
                    >
                      {topic}
                      <ArrowUpRight size={13} />
                    </Link>
                  ))}
                </div>
              )}
            </div>
          )}
          {slide === 0 && (
            <>
              <p className={s.lead}>
                <GrammarInteractiveText text={lesson.situation.description} />
              </p>
              <div className={s.situationLayout}>
                <div className={s.dialogue}>
                  {lesson.situation.dialogue.map((line, i) => (
                    <div className={s.dialogueLine} key={i}>
                      <span
                        className={`${s.avatar} ${speakerIndex(lesson, line.speaker) % 2 ? s.you : ""}`}
                        aria-hidden="true"
                      >
                        {speakerInitial(line.speaker)}
                      </span>
                      <div>
                        <small>{line.speaker}</small>
                        <Example sentence={line.sentence} lesson={lesson} />
                      </div>
                    </div>
                  ))}
                </div>
              </div>
              <section
                className={s.sceneDebrief}
                aria-label="Comprendre cette réponse"
              >
                <div className={s.sectionLabel}>
                  <HintIcon size={16} />
                  Ce que cette réponse nous dit
                </div>
                <div className={s.sceneObservations}>
                  {lesson.situation.observations.map((item, i) => (
                    <div key={i}>
                      <Concept lesson={lesson} id={item.concept} />
                      <p>
                        <GrammarInteractiveText text={item.text} />
                      </p>
                    </div>
                  ))}
                </div>
              </section>
            </>
          )}
          {slide === 1 && (
            <>
              <p className={s.lead}>
                <GrammarInteractiveText text={lesson.construction.lead} />
              </p>
              <div className={s.formulas}>
                {lesson.construction.formulas.map((formula, i) => (
                  <section className={s.formulaCard} key={formula.label}>
                    <div className={s.cardNumber}>0{i + 1}</div>
                    <div>
                      <Concept lesson={lesson} id={formula.concept} />
                      <h3>{formula.label}</h3>
                      <div className={s.formula} aria-label={formula.label}>
                        {formula.parts.map((part, j) => (
                          <span key={`${part}-${j}`}>
                            {j > 0 && <i aria-hidden="true">+</i>}
                            <b>{part}</b>
                          </span>
                        ))}
                      </div>
                      <Example lesson={lesson} sentence={formula.example} />
                    </div>
                  </section>
                ))}
              </div>
              {lesson.construction.paradigm && (
                <details className={s.details}>
                  <summary>
                    <Headphones size={17} />
                    Voir les formes et les sons
                    <DisclosureIcon size={iconSize.sm} aria-hidden="true" className={s.detailsChevron} />
                  </summary>
                  <div className={s.paradigm}>
                    <h3>{lesson.construction.paradigm.title}</h3>
                    <div className={s.paradigmGrid}>
                      {lesson.construction.paradigm.rows.map((row) => (
                        <div key={row.person}>
                          <small>{row.person}</small>
                          <span>
                            {row.stem}
                            <b>{row.ending}</b>
                          </span>
                          <i
                            aria-label={
                              row.sameSound
                                ? "Même groupe sonore"
                                : "Son distinct"
                            }
                          >
                            {row.sameSound ? "≈" : ""}
                          </i>
                        </div>
                      ))}
                    </div>
                    <p>
                      <Headphones size={16} />
                      {lesson.construction.paradigm.phonetics}
                    </p>
                    <h3>Le radical à retenir</h3>
                    {lesson.construction.paradigm.irregulars.map((item) => (
                      <div className={s.irregular} key={item.verb}>
                        <b>{item.verb}</b>
                        <ArrowRight size={15} />
                        <span>{item.stem}</span>
                        <small>{item.example}</small>
                      </div>
                    ))}
                    <p>{lesson.construction.paradigm.scope}</p>
                  </div>
                </details>
              )}
              {/* The rule first, then the full table that applies it. */}
              {lesson.construction.conjugation && (
                <ConjugationTables conjugation={lesson.construction.conjugation} />
              )}
              <aside className={s.constructionNote}>
                <span className={s.noteMark} aria-hidden="true">
                  <CircleHelp size={16} />
                </span>
                <div>
                  <strong>À savoir aussi</strong>
                  <p>
                    <GrammarInteractiveText text={lesson.construction.detail} />
                  </p>
                </div>
              </aside>
            </>
          )}
          {slide === 7 && <StudioExamples lesson={lesson} />}
          {slide === 2 && (
            <>
              <p className={s.lead}>
                <GrammarInteractiveText text={lesson.signals.lead} />
              </p>
              {/* One card, one row per clue: the clue, an arrow, what it tells you and its example (12 Nov). */}
              <div className={s.clueList}>
                {lesson.signals.items.map((item) => (
                  <section className={s.clueRow} key={item.label}>
                    <div className={s.clue}>
                      <span className={s.clueKind}>{item.kind}</span>
                      <h3 className={s.cluePill}>{item.label}</h3>
                    </div>
                    <ContinueIcon size={iconSize.md} aria-hidden="true" className={s.clueArrow} />
                    <div className={s.clueMeaning}>
                      <p>
                        <GrammarInteractiveText text={item.explanation} />
                      </p>
                      <Example lesson={lesson} sentence={item.example} />
                    </div>
                  </section>
                ))}
              </div>
              <div className={s.insight}>
                <span className={s.noteMark} aria-hidden="true">
                  <HintIcon size={16} />
                </span>
                <p>
                  <GrammarInteractiveText text={lesson.signals.caution} />
                </p>
              </div>
            </>
          )}
          {slide === 3 && (
            <>
              <p className={s.lead}>
                <GrammarInteractiveText text={lesson.contrast.lead} />
              </p>
              <div className={s.compareRows} role="list">
                {lesson.contrast.items.map((item) => (
                  <section
                    key={item.label}
                    role="listitem"
                    style={
                      {
                        "--concept": item.concept
                          ? conceptColour(lesson.concepts, item.concept)
                          : "var(--grammar)",
                      } as CSSProperties
                    }
                  >
                    <div className={s.compareLabel}>
                      <Concept lesson={lesson} id={item.concept} />
                      <h3>{item.label}</h3>
                      <MeaningTags
                        sentence={item.sentence}
                        concepts={lesson.concepts}
                        exclude={item.concept}
                      />
                    </div>
                    <Example lesson={lesson} sentence={item.sentence} />
                    <p className={s.compareMeaning}>
                      <GrammarInteractiveText text={item.meaning} />
                    </p>
                  </section>
                ))}
              </div>
              <div className={s.validNote}>
                <CheckCheck size={17} />
                {lesson.contrast.items.length === 2
                  ? "Deux phrases possibles."
                  : `${lesson.contrast.items.length} phrases possibles.`}{" "}
                Regardez ce que chacune exprime.
              </div>
            </>
          )}
          {slide === 4 && (
            <div className={s.traps}>
              {lesson.traps.items.map((item, i) => (
                <section key={item.before}>
                  <span className={s.trapIndex}>0{i + 1}</span>
                  <div className={s.correctionPair}>
                    <div>
                      <span className={s.incorrectLabel}>
                        <WarningIcon size={14} />À corriger
                      </span>
                      <p className={s.incorrect}>{item.before}</p>
                    </div>
                    <ContinueIcon className={s.correctionArrow} size={iconSize.md} aria-hidden="true" />
                    <div>
                      <span className={s.correctLabel}>
                        <CorrectIcon size={15} />
                        Forme correcte
                      </span>
                      <Example lesson={lesson} sentence={item.after} />
                    </div>
                  </div>
                  <p className={s.why}>
                    <HintIcon size={16} />
                    <GrammarInteractiveText text={item.why} />
                  </p>
                </section>
              ))}
            </div>
          )}
          {slide === 5 && (
            <>
              <p className={s.lead}>
                <GrammarInteractiveText text={lesson.usage.lead} />
              </p>
              <div className={s.usageCards}>
                {lesson.usage.items.map((item, i) => (
                  <section key={item.label}>
                    <div className={s.usageTitle}>
                      <span className={s.noteMark} aria-hidden="true">
                        {i ? <PenLine size={16} /> : <Headphones size={16} />}
                      </span>
                      <h3>{item.label}</h3>
                    </div>
                    <Example lesson={lesson} sentence={item.sentence} />
                    <p>
                      <GrammarInteractiveText text={item.note} />
                    </p>
                  </section>
                ))}
              </div>
              <div className={s.takeaway}>
                <span className={s.noteMark} aria-hidden="true">
                  <HintIcon size={16} />
                </span>
                <p>
                  <GrammarInteractiveText text={lesson.usage.takeaway} />
                </p>
              </div>
            </>
          )}
          {slide === 6 && (
            <div className={s.practice}>
              <div className={`${s.insight} ${s.practiceLead}`}>
                <span className={s.noteMark} aria-hidden="true">
                  <PenLine size={16} />
                </span>
                <p>
                  Retrouvez les exercices dans le quiz de grammaire, avec les
                  formats et interactions habituels.
                </p>
                <ControlButton
                  variant="primary"
                  size="row"
                  icon={<ContinueIcon size={iconSize.md} aria-hidden="true" />}
                  onClick={onPractice}
                >
                  Ouvrir les exercices
                </ControlButton>
              </div>
              <LessonChecks lesson={lesson} />
              <section className={s.practiceStage}>
                <div className={s.stageTitle}>
                  <span className={s.noteMark} aria-hidden="true">
                    <PenLine size={16} />
                  </span>
                  <div>
                    <small>Écriture personnelle</small>
                    <h3>{lesson.practice.production}</h3>
                  </div>
                </div>
                <label className={s.srOnly} htmlFor="studio-writing">
                  Votre texte personnel
                </label>
                <StudioEditor
                  id="studio-writing"
                  label="Votre texte personnel"
                  editorKey={`studio-${lesson.id}-guided-writing`}
                  activity={{
                    title: lesson.title,
                    instructions: lesson.practice.production,
                  }}
                  multiline
                  value={draft.writing}
                  onChange={(value) =>
                    setDraft((d) => ({ ...d, writing: value }))
                  }
                  maxLength={1800}
                  placeholder="À vous de raconter…"
                />
                <div className={s.writingMeta}>
                  <span>{draft.writing.length} / 1800</span>
                  <span>
                    {storageAvailable
                      ? "Brouillon enregistré sur cet appareil"
                      : "Enregistrement local indisponible"}
                  </span>
                </div>
                <section
                  className={s.reviewPointers}
                  aria-label="Points à vérifier dans votre texte"
                >
                  <div className={s.reviewHeading}>
                    <HintIcon size={16} />
                    <span>Avant de terminer</span>
                    <small>Quelques repères pour vous relire</small>
                  </div>
                  <ul>
                    {lesson.practice.checklist.map((text) => (
                      <li key={text}>
                        <Target size={15} />
                        <span>{text}</span>
                      </li>
                    ))}
                  </ul>
                </section>
                <StudioProductionReview
                  lessonId={lesson.id}
                  text={draft.writing}
                />
              </section>
            </div>
          )}
        </div>
      </div>
      <footer className={`${s.viewerFooter} material-panel`}>
        <ControlButton
          size="row"
          className={s.previous}
          icon={<PreviousIcon size={iconSize.md} aria-hidden="true" />}
          onClick={() => go(TEACHING_ORDER[position - 1] ?? slide)}
          disabled={slide === -1}
        >
          Précédent
        </ControlButton>
        <div className={s.progress}>
          <div
            role="progressbar"
            aria-label="Position dans la leçon"
            aria-valuemin={0}
            aria-valuemax={8}
            aria-valuenow={position}
            aria-valuetext={`Étape ${position + 1} sur 9`}
          >
            <span style={{ width: `${(position / 8) * 100}%` }} />
          </div>
          <small aria-live="polite">
            {slide === 6
              ? "Vous pouvez revenir à chaque section"
              : `Ensuite · ${STUDIO_PILLARS[TEACHING_ORDER[position + 1]].label}`}
          </small>
        </div>
        <ControlButton
          variant="primary"
          size="row"
          className={s.next}
          icon={<NextIcon size={iconSize.md} aria-hidden="true" />}
          onClick={() => go(TEACHING_ORDER[position + 1] ?? slide)}
          disabled={slide === 6}
        >
          Suivant
        </ControlButton>
      </footer>
      <div className={s.localNote}>
        <span>
          {storageAvailable
            ? "Votre position est conservée sur cet appareil."
            : "Votre position reste disponible pendant cette visite."}
        </span>
        <ControlButton
          variant="quiet"
          size="row"
          icon={<RestartIcon size={iconSize.sm} aria-hidden="true" />}
          onClick={() => {
            setDirection(-1);
            setDraft((d) => ({ ...d, slide: -1 }));
          }}
        >
          Recommencer
        </ControlButton>
      </div>
    </div>
    </ConceptDisplay.Provider>
  );
}

/** `inPlace`: in a window over another page, whose address and title it leaves alone. */
function StudioExperience({ lesson, inPlace = false }: { lesson: StudioLesson; inPlace?: boolean }) {
  const [mode, setMode] = useState<"lesson" | "practice">("lesson");
  const [targetSlide, setTargetSlide] = useState<number | undefined>();
  useEffect(() => {
    if (!inPlace && new URLSearchParams(location.search).get("mode") === "practice")
      setMode("practice");
  }, [inPlace]);
  function changeMode(next: "lesson" | "practice", slide?: number) {
    setTargetSlide(slide);
    setMode(next);
    if (inPlace) return;
    const url = new URL(location.href);
    if (next === "practice") url.searchParams.set("mode", "practice");
    else url.searchParams.delete("mode");
    history.replaceState(null, "", url);
  }
  return (
    <>
      <div className={s.experienceBar}>
        <ModeSwitch
          label="Mode de la notion"
          value={mode}
          onChange={(next) => changeMode(next)}
          items={[
            { id: "lesson", label: "Apprendre", icon: LessonIcon },
            { id: "practice", label: "Exercices", icon: TaskIcon },
          ]}
        />
        <span className={s.wordHint}>
          <InfoIcon size={iconSize.sm} aria-hidden="true" />
          Survolez ou sélectionnez un mot dans les explications.
        </span>
      </div>
      {mode === "lesson" ? (
        <LessonViewer
          lesson={lesson}
          initialSlide={targetSlide}
          headed={!inPlace}
          onPractice={() => changeMode("practice")}
        />
      ) : (
        <StudioPractice key={lesson.id} lesson={lesson} />
      )}
    </>
  );
}

/** A lesson opened from an activity: the same lesson, in a wide window over the exercise. */
export function StudioLessonOverlay({ id, title, open, onClose }: { id: string; title: string; open: boolean; onClose: () => void }) {
  const [lesson, setLesson] = useState<StudioLesson | undefined>(() => STUDIO_LESSONS.find((item) => item.id === id));
  const [error, setError] = useState("");
  useEffect(() => {
    if (STUDIO_LESSONS.some((item) => item.id === id)) return;
    let active = true;
    void fetch("/api/grammar-lab/studio/lessons?id=" + encodeURIComponent(id))
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Leçon introuvable.");
        if (active) setLesson(data.lesson);
      })
      .catch((cause) => active && setError((cause as Error).message));
    return () => {
      active = false;
    };
  }, [id]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      size="full"
      headRow
      closeButton
      scrollBody
      icon={<RowMark icon={LessonIcon} tone="grammar" size="lg" />}
      title={lesson?.title ?? title}
      description={lesson ? `${lesson.category} · ${lesson.level} · ${lesson.minutes} min` : "Votre leçon arrive"}
    >
      <ErrorMessage message={error} />
      {lesson ? (
        <div className={`${s.studio} ${s.inPlace}`} data-grammar-studio>
          <StudioExperience lesson={lesson} inPlace />
        </div>
      ) : (
        !error && <Skeleton lines={6} label="Chargement de la leçon" />
      )}
    </Dialog>
  );
}

/** The Grammaire home: the same workspace as /grammar-lab, on the Studio (12.11). */
function StudioHome() {
  const [shelf, setShelf] = useState<LabHistoryItem[] | null>(null);
  useEffect(() => {
    let active = true;
    fetch("/api/grammar-lab?view=shelf", { cache: "no-store" })
      .then((r) => r.json())
      .then((data) => active && setShelf(data.items || []))
      .catch(() => active && setShelf([]));
    return () => {
      active = false;
    };
  }, []);
  return shelf ? (
    <LabWorkspace kind="studio" initialShelf={shelf} references={[]} />
  ) : (
    <p className={s.wordHint} role="status">
      Chargement…
    </p>
  );
}

function StudioContent() {
  const requested = useSearchParams().get("lesson");
  const [lessonId, setLessonId] = useState("");
  const [generated, setGenerated] = useState<StudioLesson | null>(null);
  const [loadError, setLoadError] = useState("");
  const [lessonReady, setLessonReady] = useState(false);
  function openLesson(lesson: StudioLesson) {
    location.assign("/grammar?lesson=" + encodeURIComponent(lesson.id));
  }
  useEffect(() => {
    setGenerated(null);
    setLoadError("");
    setLessonReady(false);
    setLessonId(requested || "");
    if (!requested || STUDIO_LESSONS.some((l) => l.id === requested)) {
      setLessonReady(true);
      return;
    }
    let active = true;
    void fetch(
      "/api/grammar-lab/studio/lessons?id=" + encodeURIComponent(requested),
    )
      .then(async (response) => {
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || "Leçon introuvable.");
        if (active) setGenerated(data.lesson);
      })
      .catch((cause) => {
        if (active) setLoadError(cause.message);
      })
      .finally(() => {
        if (active) setLessonReady(true);
      });
    return () => {
      active = false;
    };
  }, [requested]);
  const lesson = generated || STUDIO_LESSONS.find((l) => l.id === lessonId);
  return (
    <div
      className={`${s.studio} ${!lessonId ? s.home : ""}`}
      data-grammar-studio
    >
      {lessonId && (
        <>
          {/* A lesson's wash is quieter than a landing's: its colours belong to the concepts. */}
          <PageWash
            skill="grammar"
            style={{ "--wash-share": "calc(var(--wash-skill-share) * 0.45)" } as CSSProperties}
          />
          <nav className={s.topbar} aria-label="Grammaire">
            <ControlLink
              href="/grammar"
              icon={<BackIcon size={iconSize.md} aria-hidden="true" />}
            >
              Toutes les leçons
            </ControlLink>
          </nav>
        </>
      )}
      {!lessonReady ? (
        <p className={s.wordHint}>Chargement…</p>
      ) : !lessonId ? (
        <StudioHome />
      ) : loadError ? (
        <p role="alert">{loadError}</p>
      ) : lesson ? (
        <StudioExperience key={lesson.id} lesson={lesson} />
      ) : (
        <p role="alert">
          Leçon introuvable. Retrouvez vos leçons depuis l’accueil.
        </p>
      )}
    </div>
  );
}

export default function StudioViewer() {
  return (
    <Suspense fallback={<p>Chargement…</p>}>
      <StudioContent />
    </Suspense>
  );
}
