// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useLayoutEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import AnswerRow, { type AnswerState } from "@/components/ui/AnswerRow";
import ControlButton from "@/components/ui/ControlButton";
import LottieMark from "@/components/ui/LottieMark";
import QuotedText from "@/components/ui/QuotedText";
import {
  ActivityIcon,
  ContinueIcon,
  DialogueIcon,
  DictationIcon,
  FormulaIcon,
  OutlineIcon,
  RegisterIcon,
  SpotErrorIcon,
  TranslateIcon,
  WordFamilyIcon,
  LinkIcon,
  SequenceIcon,
  TableIcon,
  CorrectIcon,
  EditIcon,
  ExpressionIcon,
  FlagIcon,
  HintIcon,
  iconSize,
  LessonIcon,
  ListenIcon,
  LoadingIcon,
  NoteIcon,
  PlanIcon,
  RuleIcon,
  StopIcon,
  TrapIcon,
  WarningIcon,
  WordIcon,
} from "@/components/ui/icons";
import WordCollectionAction from "@/components/vocabulary/WordCollectionAction";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { playFrenchAudio, stopFrenchAudio } from "@/lib/audioSettings";
import { runTutorAction, safeHref, type TutorActionResult } from "@/lib/tutor/actions";
import { exerciseActions, type TutorAction, type TutorPart } from "@/lib/tutor/parts";
import { splitForm, stemOf } from "@/lib/tutor/conjugation";
import { MatchPart, OrderPart, SpotPart } from "./Practice";
import { hasSentence, readableText } from "./readable-text";
import s from "./parts.module.css";

export type OnTutorAction = (action: TutorAction) => Promise<TutorActionResult> | TutorActionResult;

const skillNames = {
  listening: "Écoute",
  reading: "Lecture",
  writing: "Écriture",
  speaking: "Oral",
  grammar: "Grammaire",
  vocabulary: "Vocabulaire",
} as const;

/* What each part looks like. Its small icon carries the colour; no coloured side borders. */
const partLook = {
  word: { icon: WordIcon, label: "Carte de mot", tone: "var(--skill-vocabulary)" },
  example: { icon: ExpressionIcon, label: "Exemple", tone: "var(--skill-listening)" },
  rule: { icon: RuleIcon, label: "Règle", tone: "var(--skill-grammar)" },
  trap: { icon: TrapIcon, label: "Piège", tone: "var(--state-warn)" },
  tip: { icon: HintIcon, label: "Conseil", tone: "var(--tone-sand)" },
  quiz: { icon: FlagIcon, label: "Quiz", tone: "var(--skill-grammar)" },
  exercise: { icon: ActivityIcon, label: "Exercice", tone: "var(--skill-grammar)" },
  order: { icon: SequenceIcon, label: "Remettre dans l’ordre", tone: "var(--skill-grammar)" },
  match: { icon: LinkIcon, label: "Associer", tone: "var(--skill-vocabulary)" },
  conjugation: { icon: TableIcon, label: "Conjugaison", tone: "var(--skill-grammar)" },
  scene: { icon: DialogueIcon, label: "Jeu de rôle", tone: "var(--skill-speaking)" },
  rephrase: { icon: TranslateIcon, label: "En français", tone: "var(--flag-1)" },
  formula: { icon: FormulaIcon, label: "Formule", tone: "var(--skill-grammar)" },
  outline: { icon: OutlineIcon, label: "Plan", tone: "var(--skill-writing)" },
  spot: { icon: SpotErrorIcon, label: "Trouver l’erreur", tone: "var(--skill-grammar)" },
  register: { icon: RegisterIcon, label: "Registres", tone: "var(--skill-speaking)" },
  family: { icon: WordFamilyIcon, label: "Famille de mots", tone: "var(--skill-vocabulary)" },
  dictation: { icon: DictationIcon, label: "Dictée", tone: "var(--skill-listening)" },
} as const;

/** French the learner can click: the shared word menu, with cited terms emphasised. */
/**
 * The word menu splits a cited phrase into word and space pieces, each its own element. This marks
 * the first and last piece of each run (`data-edge`), so the stylesheet rounds the phrase's two ends
 * and it reads as one highlight. Runs only when the text changes.
 */
function useHighlightEdges(text: string) {
  const host = useRef<HTMLSpanElement>(null);
  useLayoutEffect(() => {
    const root = host.current;
    if (!root) return;
    const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT);
    let previous: HTMLElement | null = null;
    for (let node = walker.nextNode(); node; node = walker.nextNode()) {
      if (!node.textContent) continue;
      const piece = node.parentElement?.closest<HTMLElement>(".inline-quoted-term") ?? null;
      if (piece) {
        piece.removeAttribute("data-edge");
        if (!previous) piece.dataset.edge = "start";
      } else if (previous) {
        previous.dataset.edge = previous.dataset.edge === "start" ? "start end" : "end";
      }
      previous = piece;
    }
    if (previous) previous.dataset.edge = previous.dataset.edge === "start" ? "start end" : "end";
  }, [text]);
  return host;
}

function Words({ text, context }: { text: string; context?: string }) {
  const host = useHighlightEdges(text);
  return (
    <span ref={host} className={s.words}>
      <InteractiveText text={text.replace(/ ([?!:;])/gu, " $1")} contextText={context} />
    </span>
  );
}

function PartHead({ kind, children }: { kind: keyof typeof partLook; children?: ReactNode }) {
  const { icon: Icon, label, tone } = partLook[kind];
  return (
    <div className={s.partHead}>
      <span className={s.partMark} style={{ "--part-tone": tone } as CSSProperties}>
        <Icon size={iconSize.sm} />
      </span>
      <span className={s.partLabel}>{label}</span>
      {children && <span className={s.partTools}>{children}</span>}
    </div>
  );
}

function ListenButton({ text, what }: { text: string; what: string }) {
  const [phase, setPhase] = useState<"idle" | "loading" | "playing" | "failed">("idle");
  return (
    <>
      {phase === "failed" && (
        <span className={s.quiet} role="status">
          Audio indisponible
        </span>
      )}
      <ControlButton
        variant="icon"
        tooltip={phase === "playing" ? "Arrêter" : `Écouter ${what}`}
        size="inline"
          className={s.toolButton}
        disabled={phase === "loading"}
        aria-busy={phase === "loading"}
        onClick={async () => {
          if (phase === "playing") {
            stopFrenchAudio();
            return;
          }
          setPhase("loading");
          try {
            await playFrenchAudio(text, {
              source: { title: "Réponse du tuteur" },
              onStart: () => setPhase("playing"),
              onStop: () => setPhase("idle"),
              onEnded: () => setPhase("idle"),
            });
            // It can answer while the audio plays, or after it failed: only a wait ends here.
            setPhase((now) => (now === "loading" ? "idle" : now));
          } catch {
            setPhase("failed");
          }
        }}
      >
        {phase === "loading" ? (
          <LoadingIcon size={iconSize.md} className="spin" />
        ) : phase === "playing" ? (
          <StopIcon size={iconSize.sm} />
        ) : (
          <ListenIcon size={iconSize.md} />
        )}
      </ControlButton>
    </>
  );
}

const actionIcons = {
  "start-activity": ActivityIcon,
  "open-lesson": LessonIcon,
  "add-to-plan": PlanIcon,
  "save-note": NoteIcon,
} as const;

/** A button the learner presses; the tutor never does this alone. It shows what happened. */
export function ActionButton({
  action,
  onAction,
  primary = false,
}: {
  action: TutorAction;
  onAction: OnTutorAction;
  primary?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<TutorActionResult | null>(null);
  const finished = result?.status === "done" || result?.status === "already";
  const Icon = actionIcons[action.type];
  const href = safeHref(result?.href);
  return (
    <span className={s.actionSlot}>
      <ControlButton
        size="comfortable"
        variant={primary && !finished ? "primary" : "secondary"}
        icon={
          finished ? (
            <CorrectIcon size={iconSize.md} />
          ) : busy ? (
            <LoadingIcon size={iconSize.md} className="spin" />
          ) : (
            <Icon size={iconSize.md} />
          )
        }
        disabled={busy || finished}
        aria-busy={busy}
        data-action={action.type}
        data-result={result?.status}
        className={`${s.action} ${finished ? s.actionDone : ""}`}
        onClick={async () => {
          setBusy(true);
          setResult(null);
          let next: TutorActionResult;
          try {
            next = await onAction(action);
          } catch {
            next = { status: "failed", message: "Cela n’a pas pu se faire. Réessayez." };
          }
          setResult(next);
          setBusy(false);
          const target = safeHref(next.href);
          if (next.go && target) router.push(target);
        }}
      >
        {finished ? result.message : action.label}
      </ControlButton>
      {result && !finished && (
        <span className={`${s.actionNote} motion-fade-in`} role="alert" data-action-note>
          <span className={s.actionNoteText}>
            <WarningIcon size={iconSize.sm} className={s.warnIcon} />
            <span>{result.message}</span>
          </span>
          {result.status === "blocked" && href && (
            <ControlButton
              size="comfortable"
              icon={<PlanIcon size={iconSize.md} />}
              className={s.action}
              onClick={() => router.push(href)}
            >
              Ouvrir Planifier
            </ControlButton>
          )}
        </span>
      )}
    </span>
  );
}

function QuizPart({ part }: { part: Extract<TutorPart, { kind: "quiz" }> }) {
  const [picked, setPicked] = useState<number | null>(null);
  const checked = picked !== null;
  const stateOf = (index: number): AnswerState =>
    !checked ? "idle" : index === part.answer ? "right" : index === picked ? "wrong" : "idle";
  return (
    <>
      <p className={s.quizAsk}>
        <Words text={part.question} />
      </p>
      {hasSentence(part.sentence) && (
        <p className={s.quizQuestion}>
          <Words text={part.sentence!} />
        </p>
      )}
      <div role="radiogroup" aria-label="Réponses" className={s.quizRows}>
        {part.options.map((option, index) => (
          <AnswerRow
            key={option}
            number={index + 1}
            state={stateOf(index)}
            settle={checked && index === picked && index === part.answer}
            checked={index === picked}
            note={checked && index === picked && index !== part.answer ? "Votre réponse" : undefined}
            aria-disabled={checked || undefined}
            onClick={() => !checked && setPicked(index)}
          >
            {option}
          </AnswerRow>
        ))}
      </div>
      {checked && (
        <p className={`${s.quizWhy} motion-fade-in`} data-quiz-why>
          {/* Right answers only: the green Éclosion, played once. */}
          {picked === part.answer && <LottieMark name="correct" className={s.correctMark} />}
          <Words text={part.why} />
        </p>
      )}
    </>
  );
}

/** Saving a word: the shared action, then what became of it. */
function WordSave({ word, context }: { word: string; context: string }) {
  const [state, setState] = useState<"idle" | "queued" | "saved">("idle");
  return (
    <div className={s.actionRow}>
      {state === "idle" ? (
        <WordCollectionAction
          word={word}
          context={context}
          keepOpen
          control
          onQueued={() => setState("queued")}
          onSaved={() => setState("saved")}
        />
      ) : (
        <span className={`${s.savedWord} motion-fade-in`} role="status">
          <CorrectIcon size={iconSize.sm} />
          {state === "queued" ? "Fiche en préparation" : "Mot enregistré"}
        </span>
      )}
    </div>
  );
}

function Prose({ text }: { text: string }) {
  return (
    <div className={s.prose} data-part="text">
      {readableText(text).map((block, index) =>
        block.heading ? (
          <strong key={index} className={s.proseHeading}>
            <Words text={block.text} />
          </strong>
        ) : (
          <p key={index}>
            <Words text={block.text} />
          </p>
        ),
      )}
    </div>
  );
}

/**
 * The text the tutor is still writing. Plain words, set as a text part is, with its cited terms in
 * emphasis: word hover and cards come when the part is finished and drawn by `Prose`.
 */
export function WritingText({ text }: { text: string }) {
  return (
    <div className={s.prose} data-part="text" data-writing>
      {readableText(text).map((block, index) =>
        block.heading ? (
          <strong key={index} className={s.proseHeading}>
            <QuotedText text={block.text} />
          </strong>
        ) : (
          <p key={index}>
            <QuotedText text={block.text} />
          </p>
        ),
      )}
    </div>
  );
}

function PartView({ part, onAction }: { part: TutorPart; onAction: OnTutorAction }) {
  switch (part.kind) {
    case "text":
      return <Prose text={part.text} />;
    case "correction":
      return (
        <p className={s.correction} data-part={part.kind}>
          <EditIcon size={iconSize.sm} className={s.correctionIcon} />
          <span>
            <s className={s.wrong}>{part.wrong}</s>
            <ContinueIcon size={iconSize.xs} className={s.correctionArrow} aria-label="devient" />
            <strong className={s.right}>{part.right}</strong>
            <span className={s.correctionWhy}>
              <Words text={part.why} />
            </span>
          </span>
        </p>
      );
    case "word":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="word">
            <ListenButton text={part.word} what="le mot" />
          </PartHead>
          <div className={s.wordRow}>
            <strong className={s.word}>
              <Words text={part.word} context={part.meaning} />
            </strong>
            <span className={s.quiet}>{[part.grammar, part.register].filter(Boolean).join(" · ")}</span>
          </div>
          <p className={s.partText}>
            <Words text={part.meaning} />
          </p>
          {!!part.near?.length && <p className={s.quiet}>Proches : {part.near.join(", ")}</p>}
          <WordSave word={part.word} context={part.meaning} />
        </div>
      );
    case "example":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="example">
            <ListenButton text={part.french} what="l’exemple" />
          </PartHead>
          <p className={s.exampleText}>
            <Words text={part.french} />
          </p>
          {part.note && (
            <p className={s.quiet}>
              <Words text={part.note} />
            </p>
          )}
        </div>
      );
    case "rule":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="rule" />
          <strong className={s.partTitle}>
            <Words text={part.title} />
          </strong>
          <dl className={s.ruleLines}>
            {part.lines.map((line) => (
              <div key={line.use} className={s.ruleLine}>
                <dt>
                  <Words text={line.use} />
                </dt>
                <dd>
                  <Words text={line.sample} />
                </dd>
              </div>
            ))}
          </dl>
        </div>
      );
    case "trap":
    case "tip":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind={part.kind} />
          <strong className={s.partTitle}>
            <Words text={part.title} />
          </strong>
          <p className={s.partText}>
            <Words text={part.text} />
          </p>
        </div>
      );
    case "quiz":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="quiz" />
          <QuizPart part={part} />
        </div>
      );
    case "order":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="order" />
          <OrderPart part={part} />
        </div>
      );
    case "match":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="match" />
          <MatchPart part={part} />
        </div>
      );
    case "conjugation":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="conjugation" />
          <div className={s.wordRow}>
            <strong className={s.word}>
              <Words text={part.verb} context={part.meaning} />
            </strong>
            {part.meaning && <span className={s.quiet}>{part.meaning}</span>}
          </div>
          <div className={s.conjugation} data-tenses={part.tenses.length}>
            {part.tenses.map((tense, tenseIndex) => (
              <section key={tense.tense} className={s.tense} aria-label={`${part.verb}, ${tense.tense}`}>
                <div className={s.tenseHead}>
                  <span className={s.tenseName}>{tense.tense}</span>
                  <ListenButton text={tense.forms.join(", ")} what={`le ${tense.tense}`} />
                </div>
                <ol className={s.forms}>
                  {tense.forms.map((form, index) => {
                    const { pronoun, helper, stem, ending, irregular } = splitForm(form, stemOf(part.verb));
                    return (
                      <li
                        key={index}
                        className={`${s.formRow} motion-enter`}
                        style={{ "--motion-order": tenseIndex * 2 + index } as CSSProperties}
                        aria-label={form}
                      >
                        <span className={s.formPronoun} aria-hidden="true">{pronoun}</span>
                        <span className={s.formVerb} aria-hidden="true">
                          {helper && <span className={s.formHelper}>{helper} </span>}
                          {stem}
                          <mark className={s.formEnding} data-irregular={irregular || undefined}>
                            {ending}
                          </mark>
                        </span>
                      </li>
                    );
                  })}
                </ol>
              </section>
            ))}
          </div>
          {(() => {
            const forms = part.tenses.flatMap((tense) => tense.forms.map((form) => splitForm(form, stemOf(part.verb))));
            return (
              <p className={s.conjugationKey}>
                <span className={s.formEnding}>terminaison</span>
                {forms.some((form) => form.irregular) && (
                  <>
                    {" "}
                    <span className={s.formEnding} data-irregular>
                      forme irrégulière
                    </span>
                  </>
                )}
                {forms.some((form) => form.helper) && <> · auxiliaire en gras</>}
              </p>
            );
          })()}
          {part.note && (
            <p className={s.quiet}>
              <Words text={part.note} />
            </p>
          )}
        </div>
      );
    case "scene":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="scene">
            <ListenButton text={part.line} what="la réplique" />
          </PartHead>
          <strong className={s.partTitle}>{part.title}</strong>
          {part.setting && (
            <p className={s.quiet}>
              <Words text={part.setting} />
            </p>
          )}
          <p className={s.sceneLine}>
            <span className={s.sceneWho}>{part.character}</span>
            <span>
              <Words text={part.line} />
            </span>
          </p>
        </div>
      );
    case "rephrase":
      return (
        <div className={`${s.part} ${s.rephrase}`} data-part={part.kind}>
          <PartHead kind="rephrase">
            <ListenButton text={part.french} what="la phrase en français" />
          </PartHead>
          <p className={s.rephraseText}>
            <Words text={part.french} />
          </p>
          {part.note && (
            <p className={s.quiet}>
              <Words text={part.note} />
            </p>
          )}
        </div>
      );
    case "formula":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="formula" />
          <strong className={s.partTitle}>
            <Words text={part.title} />
          </strong>
          {/* Each block over the piece of the example it stands for. */}
          <div className={s.formula} role="list">
            {part.blocks.map((block, index) => (
              <div
                key={index}
                role="listitem"
                className={`${s.formulaCell} motion-enter`}
                style={{ "--motion-order": index } as CSSProperties}
              >
                <span className={s.formulaBlock}>{block}</span>
                <span className={s.formulaExample}>
                  <Words text={part.example[index]} />
                </span>
              </div>
            ))}
          </div>
          {part.note && (
            <p className={s.quiet}>
              <Words text={part.note} />
            </p>
          )}
        </div>
      );
    case "outline":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="outline" />
          <strong className={s.partTitle}>
            <Words text={part.title} />
          </strong>
          <ol className={s.outline}>
            {part.steps.map((step, index) => (
              <li
                key={index}
                className={`${s.outlineStep} motion-enter`}
                style={{ "--motion-order": index } as CSSProperties}
              >
                <span className={s.outlineNumber} aria-hidden="true">
                  {index + 1}
                </span>
                <div className={s.outlineBody}>
                  <span className={s.outlineLabel}>{step.label}</span>
                  {step.phrases.map((phrase) => (
                    <span key={phrase} className={s.outlinePhrase}>
                      <Words text={phrase} />
                    </span>
                  ))}
                </div>
              </li>
            ))}
          </ol>
        </div>
      );
    case "spot":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="spot" />
          <SpotPart part={part} />
        </div>
      );
    case "register":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="register" />
          {part.meaning && (
            <p className={s.quiet}>
              <Words text={part.meaning} />
            </p>
          )}
          <div className={s.registers}>
            {(
              [
                ["familiar", "Familier", part.familiar],
                ["standard", "Courant", part.standard],
                ["formal", "Soutenu", part.formal],
              ] as const
            ).map(([level, name, sentence], index) => (
              <div
                key={level}
                className={`${s.register} motion-enter`}
                data-level={level}
                style={{ "--motion-order": index } as CSSProperties}
              >
                <div className={s.registerHead}>
                  <span className={s.registerName}>{name}</span>
                  <ListenButton text={sentence} what={`la phrase ${name.toLowerCase()}`} />
                </div>
                <p className={s.registerText}>
                  <Words text={sentence} />
                </p>
              </div>
            ))}
          </div>
          {part.note && (
            <p className={s.quiet}>
              <Words text={part.note} />
            </p>
          )}
        </div>
      );
    case "family":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="family" />
          <strong className={s.word}>
            <Words text={part.root} />
          </strong>
          <ul className={s.family}>
            {part.members.map((member, index) => (
              <li
                key={member.word}
                className={`${s.familyMember} motion-enter`}
                style={{ "--motion-order": index } as CSSProperties}
              >
                <span className={s.familyWord}>
                  <Words text={member.word} context={member.meaning} />
                </span>
                <span className={s.familyGrammar}>{member.grammar}</span>
                {member.meaning && <span className={s.familyMeaning}>{member.meaning}</span>}
              </li>
            ))}
          </ul>
        </div>
      );
    case "dictation":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="dictation">
            <ListenButton text={part.sentence} what="la phrase" />
          </PartHead>
          <OrderPart
            part={{
              kind: "order",
              prompt: "Écoutez la phrase, puis reconstruisez-la avec les mots.",
              words: part.sentence.split(/\s+/u),
              why: part.why,
            }}
          />
        </div>
      );
    case "exercise": {
      const meta = [
        skillNames[part.skill],
        part.minutes && `${part.minutes} min`,
        part.questions && `${part.questions} questions`,
      ].filter(Boolean);
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="exercise" />
          <strong className={s.partTitle}>
            <Words text={part.title} />
          </strong>
          <p className={s.quiet}>{meta.join(" · ")}</p>
          <div className={s.actionRow}>
            {exerciseActions(part).map((action, index) => (
              <ActionButton key={action.type} action={action} onAction={onAction} primary={index === 0} />
            ))}
          </div>
        </div>
      );
    }
    case "actions":
      return (
        <div className={s.actionRow} data-part={part.kind}>
          {part.items.map((action, index) => (
            <ActionButton key={`${action.type}-${index}`} action={action} onAction={onAction} />
          ))}
        </div>
      );
  }
}

/**
 * A reply, part by part. `onAction` runs a button's action and returns what happened; without it the
 * buttons use `runTutorAction`, so pass one to add the conversation and the level.
 */
export function ReplyParts({
  parts,
  onAction = (action) => runTutorAction(action),
  settled = 0,
  children,
}: {
  parts: readonly TutorPart[];
  onAction?: OnTutorAction;
  /** The first parts already on screen while the reply was written: they don't arrive again. */
  settled?: number;
  /** What follows the parts, such as the text still being written. */
  children?: ReactNode;
}) {
  return (
    <div className={s.parts} data-reply-parts>
      {parts.map((part, index) => (
        // Parts arrive in turn, once: when the reply does, or each as it is written.
        <div
          key={`${part.kind}-${index}`}
          className={index < settled ? s.partSlot : `${s.partSlot} motion-enter`}
          style={{ "--motion-order": Math.max(0, index - settled) } as CSSProperties}
        >
          <PartView part={part} onAction={onAction} />
        </div>
      ))}
      {children}
    </div>
  );
}

export default ReplyParts;
