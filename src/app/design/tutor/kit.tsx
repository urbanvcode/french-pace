// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import AnswerRow, { type AnswerState } from "@/components/ui/AnswerRow";
import Chip, { AttachedChip, ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import {
  ActivityIcon,
  AddIcon,
  ContinueIcon,
  CopyIcon,
  CorrectIcon,
  DeleteIcon,
  ExpressionIcon,
  HintIcon,
  ImageIcon,
  LessonIcon,
  ListenIcon,
  MoreIcon,
  NoteIcon,
  OfflineIcon,
  OptionsIcon,
  PlanIcon,
  RefreshIcon,
  RuleIcon,
  SavedWordIcon,
  ScreenIcon,
  SearchIcon,
  SendIcon,
  SettingsIcon,
  StopIcon,
  TodayIcon,
  TrapIcon,
  WarningIcon,
  WordIcon,
  EditIcon,
  FlagIcon,
  iconSize,
} from "@/components/ui/icons";
import Popover from "@/components/ui/Popover";
import { GeneratingLine } from "@/components/ui/Progress";
import QuotedText from "@/components/ui/QuotedText";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import TooltipButton from "@/components/ui/TooltipButton";
import type { SkillId } from "@/lib/skill-appearance";
import {
  attachedForPage,
  attachedOnLesson,
  history,
  notes,
  waitQuestion,
  type Attached,
  type Form,
  type Part,
} from "./content";
import s from "./kit.module.css";

export function Rich({ text }: { text: string }) {
  return <QuotedText text={text.replace(/ ([?!:;])/g, " $1")} />;
}

/* What each part looks like. Its small icon carries the colour; no coloured side borders. */
const partLook = {
  word: { icon: WordIcon, label: "Carte de mot", tone: "var(--skill-vocabulary)" },
  example: { icon: ExpressionIcon, label: "Exemple", tone: "var(--skill-listening)" },
  rule: { icon: RuleIcon, label: "Règle", tone: "var(--skill-grammar)" },
  trap: { icon: TrapIcon, label: "Piège", tone: "var(--state-warn)" },
  tip: { icon: HintIcon, label: "Conseil", tone: "var(--tone-sand)" },
  quiz: { icon: FlagIcon, label: "Quiz", tone: "var(--skill-grammar)" },
  exercise: { icon: ActivityIcon, label: "Exercice", tone: "var(--skill-grammar)" },
} as const;

export function PartMark({ kind }: { kind: keyof typeof partLook }) {
  const { icon: Icon, tone } = partLook[kind];
  return (
    <span className={s.partMark} style={{ "--part-tone": tone } as CSSProperties}>
      <Icon size={iconSize.sm} />
    </span>
  );
}

function PartHead({
  kind,
  children,
}: {
  kind: keyof typeof partLook;
  children?: ReactNode;
}) {
  return (
    <div className={s.partHead}>
      <PartMark kind={kind} />
      <span className={s.partLabel}>{partLook[kind].label}</span>
      {children && <span className={s.partTools}>{children}</span>}
    </div>
  );
}

function ListenButton({ what }: { what: string }) {
  return (
    <ControlButton variant="icon" tooltip={`Écouter ${what}`} className={s.toolButton}>
      <ListenIcon size={iconSize.md} />
    </ControlButton>
  );
}

/** A button the learner presses; the tutor never does this alone. It shows its result. */
export function ActionButton({
  icon,
  label,
  done,
  primary = false,
}: {
  icon: ReactNode;
  label: string;
  done: string;
  primary?: boolean;
}) {
  const [pressed, setPressed] = useState(false);
  return (
    <ControlButton
      size="comfortable"
      variant={primary && !pressed ? "primary" : "secondary"}
      icon={pressed ? <CorrectIcon size={iconSize.md} /> : icon}
      disabled={pressed}
      onClick={() => setPressed(true)}
      data-action={label}
      className={s.action}
    >
      {pressed ? done : label}
    </ControlButton>
  );
}

function QuizPart({ part }: { part: Extract<Part, { kind: "quiz" }> }) {
  const [picked, setPicked] = useState<number | null>(null);
  const checked = picked !== null;
  const stateOf = (index: number): AnswerState =>
    !checked
      ? "idle"
      : index === part.answer
        ? "right"
        : index === picked
          ? "wrong"
          : "idle";
  return (
    <>
      <p className={s.quizAsk}>{part.question}</p>
      <p className={s.quizQuestion}>{part.sentence}</p>
      <div role="radiogroup" aria-label="Réponses" className={s.quizRows}>
        {part.options.map((option, index) => (
          <AnswerRow
            key={option}
            number={index + 1}
            state={stateOf(index)}
            settle={checked && index === picked && index === part.answer}
            checked={index === picked}
            note={
              checked && index === picked && index !== part.answer
                ? "Votre réponse"
                : undefined
            }
            aria-disabled={checked || undefined}
            onClick={() => !checked && setPicked(index)}
          >
            {option}
          </AnswerRow>
        ))}
      </div>
      {checked && (
        <p className={`${s.quizWhy} motion-fade-in`}>
          <Rich text={part.why} />
        </p>
      )}
    </>
  );
}

export function PartView({ part }: { part: Part }) {
  switch (part.kind) {
    case "text":
      return (
        <p className={s.prose} data-part={part.kind}>
          <Rich text={part.text} />
        </p>
      );
    case "correction":
      return (
        <p className={s.correction} data-part={part.kind}>
          <EditIcon size={iconSize.sm} className={s.correctionIcon} />
          <span>
            <s className={s.wrong}>{part.wrong}</s>
            <ContinueIcon size={iconSize.xs} className={s.correctionArrow} aria-label="devient" />
            <strong className={s.right}>{part.right}</strong>
            <span className={s.correctionWhy}>
              <Rich text={part.why} />
            </span>
          </span>
        </p>
      );
    case "word":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="word">
            <ListenButton what="le mot" />
          </PartHead>
          <div className={s.wordRow}>
            <strong className={s.word}>{part.word}</strong>
            <span className={s.quiet}>{part.grammar} · {part.register}</span>
          </div>
          <p className={s.partText}>{part.meaning}</p>
          <p className={s.quiet}>Proches : {part.near}</p>
          <div className={s.actionRow}>
            <ActionButton
              icon={<SavedWordIcon size={iconSize.md} />}
              label="Enregistrer le mot"
              done="Mot enregistré"
            />
          </div>
        </div>
      );
    case "example":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="example">
            <ListenButton what="l’exemple" />
          </PartHead>
          <p className={s.exampleText}>{part.french}</p>
          <p className={s.quiet}>{part.note}</p>
        </div>
      );
    case "rule":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="rule" />
          <strong className={s.partTitle}>{part.title}</strong>
          <dl className={s.ruleLines}>
            {part.lines.map((line) => (
              <div key={line.use} className={s.ruleLine}>
                <dt>
                  <Rich text={line.use} />
                </dt>
                <dd>{line.sample}</dd>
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
            <Rich text={part.title} />
          </strong>
          <p className={s.partText}>
            <Rich text={part.text} />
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
    case "exercise":
      return (
        <div className={s.part} data-part={part.kind}>
          <PartHead kind="exercise" />
          <strong className={s.partTitle}>{part.title}</strong>
          <p className={s.quiet}>{part.meta}</p>
          <div className={s.actionRow}>
            <ActionButton
              primary
              icon={<ActivityIcon size={iconSize.md} />}
              label="Ouvrir dans Activités"
              done="Ouvert dans Activités"
            />
            <ActionButton
              icon={<PlanIcon size={iconSize.md} />}
              label="Ajouter à mon plan"
              done="Ajouté à mon plan"
            />
          </div>
        </div>
      );
    case "actions":
      return (
        <div className={s.actionRow} data-part={part.kind}>
          <ActionButton
            icon={<ActivityIcon size={iconSize.md} />}
            label="Lancer la dictée du jour"
            done="Dictée lancée"
          />
          <ActionButton
            icon={<LessonIcon size={iconSize.md} />}
            label="Ouvrir la leçon sur le subjonctif"
            done="Leçon ouverte"
          />
          <ActionButton
            icon={<PlanIcon size={iconSize.md} />}
            label="Ajouter une révision au plan"
            done="Ajoutée au plan"
          />
          <ActionButton
            icon={<NoteIcon size={iconSize.md} />}
            label="Garder en note"
            done="Note gardée"
          />
        </div>
      );
  }
}

/** Under each reply: listening and copying, quietly. */
export function ReplyTools() {
  return (
    <div className={s.replyTools}>
      <ControlButton variant="icon" tooltip="Écouter la réponse" className={s.toolButton}>
        <ListenIcon size={iconSize.md} />
      </ControlButton>
      <ControlButton variant="icon" tooltip="Copier la réponse" className={s.toolButton}>
        <CopyIcon size={iconSize.md} />
      </ControlButton>
    </div>
  );
}

const attachedIcons = {
  screen: ScreenIcon,
  selection: ExpressionIcon,
  today: TodayIcon,
  mistakes: WarningIcon,
  words: SavedWordIcon,
  writing: EditIcon,
} as const;

export function AttachedIcon({ item }: { item: Attached }) {
  const Icon = attachedIcons[item.icon];
  return <Icon size={iconSize.sm} />;
}

/** What the tutor sees, and taking things off it. */
export function useAttached(form: Form) {
  const start: readonly Attached[] = form === "mini" ? attachedOnLesson : attachedForPage;
  const [items, setItems] = useState<readonly Attached[]>(start);
  return {
    items,
    all: start,
    has: (id: string) => items.some((item) => item.id === id),
    remove: (id: string) => setItems((now) => now.filter((item) => item.id !== id)),
    toggle: (id: string) =>
      setItems((now) =>
        now.some((item) => item.id === id)
          ? now.filter((item) => item.id !== id)
          : start.filter((item) => item.id === id || now.includes(item)),
      ),
  };
}
export type AttachedState = ReturnType<typeof useAttached>;

/** The first few as chips, the rest behind "+3". `limit` keeps it on one line in a small window. */
export function AttachedChips({
  state,
  limit = 99,
}: {
  state: AttachedState;
  limit?: number;
}) {
  const shown = state.items.slice(0, limit);
  const rest = state.items.slice(limit);
  const chip = (item: Attached) => (
    <AttachedChip
      key={item.id}
      icon={<AttachedIcon item={item} />}
      removeLabel={`Retirer : ${item.label}`}
      onRemove={() => state.remove(item.id)}
    >
      {item.label}
    </AttachedChip>
  );
  if (!state.items.length)
    return <span className={s.quiet}>Le tuteur ne voit rien de plus que vos messages.</span>;
  return (
    <div className={s.attached} data-attached>
      {shown.map(chip)}
      {rest.length > 0 && (
        <Popover
          label="Ce que le tuteur voit aussi"
          align="start"
          trigger={(props) => (
            <TooltipButton
              {...props}
              tooltip="Voir tout ce que le tuteur voit"
              className={s.moreAttached}
            >
              +{rest.length}
            </TooltipButton>
          )}
        >
          <div className={s.attachedPopover}>
            <span className={s.quiet}>Le tuteur voit aussi</span>
            {rest.map(chip)}
          </div>
        </Popover>
      )}
    </div>
  );
}

/** Level and French-only, in one small control. */
export function LevelControl({ compact = false }: { compact?: boolean }) {
  const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
  const [level, setLevel] = useState("B2");
  const [french, setFrench] = useState(true);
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
          {french && !compact ? " · Français" : ""}
        </ControlButton>
      )}
    >
      <div className={s.levelPopover}>
        <ChipRow label="Niveau">
          {levels.map((name) => (
            <Chip key={name} selected={name === level} onClick={() => setLevel(name)}>
              {name}
            </Chip>
          ))}
        </ChipRow>
        <Toggle
          label="Français uniquement"
          hint="Le tuteur répond toujours en français."
          checked={french}
          onChange={(event) => setFrench(event.target.checked)}
        />
      </div>
    </Popover>
  );
}

/** The writing area. The picture control shows only on a connection that accepts images. */
export function Composer({
  attached,
  draft = "",
  disabled = false,
  images,
  placeholder = "Écrivez au tuteur…",
  className = "",
  lead,
  autoFocus = false,
}: {
  attached?: ReactNode;
  draft?: string;
  disabled?: boolean;
  images: boolean;
  placeholder?: string;
  className?: string;
  lead?: ReactNode;
  autoFocus?: boolean;
}) {
  const [text, setText] = useState(draft);
  useEffect(() => setText(draft), [draft]);
  return (
    <form
      className={`${s.composer} ${className}`}
      data-composer
      onSubmit={(event) => event.preventDefault()}
    >
      {attached && <div className={s.composerTop}>{attached}</div>}
      <div className={s.composerRow}>
        {lead}
        {images && (
          <ControlButton
            variant="icon"
            tooltip="Joindre une image"
            data-image-control
            disabled={disabled}
            className={s.toolButton}
          >
            <ImageIcon size={iconSize.md} />
          </ControlButton>
        )}
        <textarea
          rows={1}
          aria-label="Votre message au tuteur"
          className={s.input}
          placeholder={disabled ? "Le tuteur a besoin d’une connexion" : placeholder}
          disabled={disabled}
          value={text}
          autoFocus={autoFocus}
          onChange={(event) => setText(event.target.value)}
        />
        <ControlButton
          variant="icon"
          emphasis
          tooltip="Envoyer"
          type="submit"
          disabled={disabled || !text.trim()}
        >
          <SendIcon size={iconSize.md} />
        </ControlButton>
      </div>
    </form>
  );
}

function usePhase(scene: "wait" | "error" | "offline" | string) {
  const [phase, setPhase] = useState(scene);
  useEffect(() => setPhase(scene), [scene]);
  return [phase, setPhase] as const;
}

/**
 * Wait, cancel, error and retry, as the sample shows them. A failed turn isn't a chat message: the
 * question stays in the writing area, so nothing is retyped and nothing reaches the next prompt.
 */
export function useTurn(scene: string) {
  const [phase, setPhase] = usePhase(scene);
  const draft = phase === "error" || phase === "cancelled" ? waitQuestion : "";
  return {
    phase,
    draft,
    setPhase,
    /** The question appears in the conversation only while it's on its way. */
    questionShown: phase === "wait",
  };
}
export type Turn = ReturnType<typeof useTurn>;

export function WaitLine({ turn }: { turn: Turn }) {
  const [seconds, setSeconds] = useState(6);
  useEffect(() => {
    const timer = setInterval(() => setSeconds((now) => now + 1), 1000);
    return () => clearInterval(timer);
  }, []);
  const label = seconds < 10 ? "Le tuteur lit votre message" : "Le tuteur rédige sa réponse";
  return (
    <div className={`${s.notice} motion-fade-in`} data-wait>
      <GeneratingLine
        label={label}
        elapsed={`${seconds} s`}
        progress={1 - Math.exp(-seconds / 14)}
        action={
          <ControlButton
            size="comfortable"
            icon={<StopIcon size={iconSize.sm} />}
            onClick={() => turn.setPhase("cancelled")}
          >
            Annuler
          </ControlButton>
        }
      />
    </div>
  );
}

export function TurnNotice({ turn }: { turn: Turn }) {
  if (turn.phase === "wait") return <WaitLine turn={turn} />;
  if (turn.phase === "cancelled")
    return (
      <p className={`${s.quietNotice} motion-fade-in`} data-cancelled>
        Réponse annulée. Votre question est de nouveau ci-dessous.
      </p>
    );
  if (turn.phase === "error")
    return (
      <div className={`${s.notice} ${s.noticeRow} motion-fade-in`} role="alert" data-error>
        <WarningIcon size={iconSize.lg} className={s.warnIcon} />
        <div className={s.noticeText}>
          <strong>Le tuteur n’a pas pu répondre.</strong>
          <span>Votre question est restée ci-dessous, vous n’avez rien à retaper.</span>
        </div>
        <ControlButton
          size="comfortable"
          variant="primary"
          icon={<RefreshIcon size={iconSize.md} />}
          onClick={() => turn.setPhase("wait")}
        >
          Réessayer
        </ControlButton>
      </div>
    );
  if (turn.phase === "offline")
    return (
      <div className={`${s.notice} ${s.noticeRow} motion-fade-in`} data-offline>
        <OfflineIcon size={iconSize.lg} className={s.mutedIcon} />
        <div className={s.noticeText}>
          <strong>Aucune connexion pour le tuteur.</strong>
          <span>Choisissez-en une dans Réglages. Vos conversations restent ici.</span>
        </div>
        <ControlButton
          size="comfortable"
          variant="primary"
          icon={<SettingsIcon size={iconSize.md} />}
        >
          Ouvrir Réglages
        </ControlButton>
      </div>
    );
  return null;
}

export function StarterList({
  starters,
  className = "",
}: {
  starters: readonly { id: string; skill: string; group: string; text: string }[];
  className?: string;
}) {
  return (
    <ul className={`${s.starters} ${className}`} data-starters>
      {starters.map((starter) => (
        <li key={starter.id}>
          <SurfaceButton className={s.starter}>
            <SkillMark skill={starter.skill as SkillId} size="sm" />
            <span className={s.starterText}>
              <span className={s.starterGroup}>{starter.group}</span>
              <span>{starter.text}</span>
            </span>
            <MoreIcon size={iconSize.md} className={s.mutedIcon} />
          </SurfaceButton>
        </li>
      ))}
    </ul>
  );
}

/** Conversations and notes, the second being the proposed home for "Garder en note". */
export function HistoryPanel({
  active,
  initialQuery = "",
  onOpen,
}: {
  active?: string;
  initialQuery?: string;
  onOpen?: () => void;
}) {
  const [tab, setTab] = useState<"talks" | "notes">("talks");
  const [query, setQuery] = useState(initialQuery);
  const groups = useMemo(() => {
    const wanted = query.trim().toLowerCase();
    return history
      .map((group) => ({
        ...group,
        rows: group.rows.filter((row) => row.title.toLowerCase().includes(wanted)),
      }))
      .filter((group) => group.rows.length);
  }, [query]);
  return (
    <div className={s.history} data-history>
      <label className={s.search}>
        <SearchIcon size={iconSize.md} className={s.mutedIcon} />
        <input
          type="search"
          aria-label="Chercher dans l’historique"
          placeholder="Chercher"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
      </label>
      <Tabs
        label="Historique"
        value={tab}
        onChange={setTab}
        items={[
          { id: "talks", label: "Conversations" },
          { id: "notes", label: "Notes" },
        ]}
      />
      {tab === "talks" ? (
        <div className={s.historyList}>
          {groups.map((group) => (
            <section key={group.group} className={s.historyGroup}>
              <h3 className={s.historyHeading}>{group.group}</h3>
              {group.rows.map((row) => (
                <div key={row.id} className={s.historyRow} data-active={row.id === active || undefined}>
                  <SurfaceButton className={s.historyOpen} onClick={onOpen}>
                    <span className={s.historyTitle}>
                      <Rich text={row.title} />
                    </span>
                    <span className={s.historyMeta}>{row.meta}</span>
                  </SurfaceButton>
                  <ControlButton
                    variant="icon"
                    tooltip={`Supprimer : ${row.title.replace(/[«»]/g, "")}`}
                    className={s.historyDelete}
                  >
                    <DeleteIcon size={iconSize.sm} />
                  </ControlButton>
                </div>
              ))}
            </section>
          ))}
          {!groups.length && <p className={s.quiet}>Rien ne correspond à cette recherche.</p>}
        </div>
      ) : (
        <div className={s.historyList} data-notes>
          {notes.map((note) => (
            <div key={note.id} className={s.noteRow}>
              <NoteIcon size={iconSize.sm} className={s.mutedIcon} />
              <div className={s.noteText}>
                <span>
                  <Rich text={note.text} />
                </span>
                <span className={s.historyMeta}>{note.meta}</span>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** Scrolls its child list so the wanted message starts near the top. */
export function useScrollTo(at: string, deps: unknown[] = []) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const scroller = ref.current;
    if (!scroller) return;
    if (at === "end") {
      scroller.scrollTop = scroller.scrollHeight;
      return;
    }
    const target = at && scroller.querySelector<HTMLElement>(`[data-at="${at}"]`);
    scroller.scrollTop = target
      ? target.getBoundingClientRect().top -
        scroller.getBoundingClientRect().top +
        scroller.scrollTop -
        16
      : 0;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [at, ...deps]);
  return ref;
}

export function NewChatButton() {
  return (
    <ControlButton variant="icon" tooltip="Nouvelle conversation">
      <AddIcon size={iconSize.md} />
    </ControlButton>
  );
}

export { ControlGroup };
