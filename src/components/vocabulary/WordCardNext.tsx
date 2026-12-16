// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import type { WordDetails } from "@/lib/vocabulary";
import { vocabularyHeadword } from "@/lib/vocabulary-headword";
import { frequencyLabel, frequencyRank } from "@/lib/frequency";
import { getAudioSettings, playFrenchAudio, saveAudioSettings, subscribeAudioSettings } from "@/lib/audioSettings";
import { wordStatusTone } from "@/lib/word-action-tones";
import { useAIProvider } from "@/lib/use-ai-provider";
import { sessionAIKey, withSessionAI } from "@/lib/session-ai-cache";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import Tabs from "@/components/ui/Tabs";
import Popover, { MenuItem } from "@/components/ui/Popover";
import AnimatedWord from "@/components/ui/AnimatedWord";
import SoundBars from "@/components/ui/SoundBars";
import IconMark from "@/components/ui/IconMark";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import {
  AskPracticeIcon,
  BackIcon,
  CloseIcon,
  DeleteIcon,
  DifficultyIcon,
  EasyIcon,
  ExpandIcon,
  FavoriteIcon,
  HardIcon,
  KeywordIcon,
  LessonIcon,
  ListenIcon,
  LoadingIcon,
  MinimizeIcon,
  MoreActionsIcon,
  PhrasesIcon,
  RevisionIcon,
  SaveWordIcon,
  SpeedIcon,
  TableIcon,
  TranslateIcon,
  TrapIcon,
  WordFamilyIcon,
  iconSize,
  learningStatusIcons,
} from "@/components/ui/icons";
import { ErrorMessage, post } from "../ui";
import { buildVisibleConjugations, type CollectionWord } from "./WordCard";
import WordFormAnalysis, { type WordForm } from "./WordFormAnalysis";
import WordEnrichment from "./WordEnrichment";
import InteractiveText from "./InteractiveText";
import { PronunciationText, usePronunciationMode } from "./PronunciationToggle";
import WordCardNextLists from "./WordCardNextLists";
import WordCardNextExamples from "./WordCardNextExamples";
import { Conjugation, Grammar, Relations } from "./WordCardNextParts";
import WordCardNextPractice from "./WordCardNextPractice";
import s from "./WordCardNext.module.css";

type Tab = "meaning" | "examples" | "relations" | "forms" | "practice";
type Status = "to_learn" | "learning" | "review" | "mastered";
type Difficulty = "easy" | "medium" | "hard";

/** What a tab needs from the card: the word shown, how to hear a text and how to open another word. */
export type WordCardNextContext = {
  word: CollectionWord;
  root: CollectionWord;
  details: WordDetails | null;
  /** Every written form of the word, so a sentence can show where it is used. */
  forms: string[];
  playing: string | null;
  listen: (text: string) => void;
  /** Open another word in the card. `family` moves inside the word's family, without a way back. */
  open: (query: string, partOfSpeech?: string, family?: boolean) => void;
  busy: boolean;
  onTagClick?: (tag: string) => void;
  setError: (message: string) => void;
};

const statuses: [Status, string][] = [
  ["to_learn", "À apprendre"],
  ["learning", "En cours"],
  ["review", "À réviser"],
  ["mastered", "Acquis"],
];
const difficulties = [
  ["easy", "Facile", EasyIcon],
  ["medium", "Moyenne", DifficultyIcon],
  ["hard", "Difficile", HardIcon],
] as const;
const speeds = [1, 0.85, 0.75, 1.15];
const estimates: Record<string, string> = {
  very_common: "Très fréquent",
  common: "Courant",
  occasional: "Occasionnel",
  rare: "Rare",
};

const tint = (value: string) => ({ "--control-tint": value }) as CSSProperties;

const fromSaved = (saved: Record<string, any>, details: WordDetails | null): CollectionWord => ({
  id: saved.id,
  french: saved.french,
  english: saved.english,
  definitionFrench: saved.definitionFrench,
  grammarFrench: saved.grammarFrench,
  partOfSpeech: saved.partOfSpeech,
  cefrLevel: saved.cefrLevel,
  notes: saved.notes,
  contextSentence: saved.contextSentence,
  learned: Boolean(saved.learnedAt),
  status: saved.status,
  difficulty: saved.difficulty,
  favorite: saved.favorite,
  repetitions: saved.repetitions || 0,
  details,
});
function parseDetails(value: unknown): WordDetails | null {
  try {
    return typeof value === "string" ? JSON.parse(value) : ((value as WordDetails) ?? null);
  } catch {
    return null;
  }
}

/**
 * The word card in the large-type style (13 Nov 2026): the word leads, its state sits on one quiet
 * row above it, and each tab is set in big type with the part that matters in the vocabulary colour.
 * It does what the current card does (WordCard.tsx), through the same routes: only the look is new.
 */
export default function WordCardNext({
  word,
  expanded = false,
  onToggleExpand,
  onClose,
  onTagClick,
  onDeleted,
  formAnalysis,
}: {
  word: CollectionWord;
  expanded?: boolean;
  onToggleExpand?: () => void;
  onClose?: () => void;
  onTagClick?: (tag: string) => void;
  onDeleted?: () => void;
  /** The form the learner clicked in a text, when the card opened from one. */
  formAnalysis?: WordForm;
}) {
  const router = useRouter();
  const { provider } = useAIProvider();
  const { confirm, confirmDialog } = useConfirmDialog();
  const { mode } = usePronunciationMode();

  const [rootWord, setRootWord] = useState(word);
  const [activeWord, setActiveWord] = useState(word);
  const [history, setHistory] = useState<CollectionWord[]>([]);
  const [status, setStatus] = useState<Status>((word.status as Status) || (word.learned ? "mastered" : "to_learn"));
  const [difficulty, setDifficulty] = useState<Difficulty>((word.difficulty as Difficulty) || "medium");
  const [favorite, setFavorite] = useState(Boolean(word.favorite));
  const [tab, setTab] = useState<Tab>("meaning");
  const [busy, setBusy] = useState(false);
  const [loadingWord, setLoadingWord] = useState(false);
  const [error, setError] = useState("");
  const [detailsSerial, setDetailsSerial] = useState(0);
  const [playing, setPlaying] = useState<string | null>(null);
  const [speed, setSpeed] = useState(1);
  const [shown, setShown] = useState<Set<string>>(new Set());
  const [translations, setTranslations] = useState<Record<string, string>>({});
  const [translating, setTranslating] = useState("");

  useEffect(() => {
    try {
      setSpeed(getAudioSettings().speed);
    } catch {}
    return subscribeAudioSettings((settings) => setSpeed(settings.speed));
  }, []);

  const d = activeWord.details;
  const unsaved = activeWord.saved === false || activeWord.id.startsWith("family-preview:");
  const isVerb = activeWord.partOfSpeech === "verbe" || d?.partOfSpeech === "verbe";
  const headword = vocabularyHeadword(activeWord.french, activeWord.partOfSpeech, d?.gender, d?.grammarFrench);
  const forms = useMemo(() => {
    const tables = isVerb ? buildVisibleConjugations(d) : [];
    return Array.from(
      new Set(
        [
          ...(d?.inflections || []).map((entry) => entry.form),
          ...(d?.conjugations || []).flatMap((table) => table.forms.map((form) => form.form)),
          ...tables.flatMap((table) => table.forms.map((form) => form.form.replace(/^en\s+/i, "").trim())),
          // Highlight the verb itself rather than an auxiliary or a whole construction.
        ].filter((form) => !isVerb || !/\s/.test(form.trim())),
      ),
    );
  }, [d, isVerb]);

  function showWord(next: CollectionWord) {
    setActiveWord(next);
    setStatus((next.status as Status) || (next.learned ? "mastered" : "to_learn"));
    setDifficulty((next.difficulty as Difficulty) || "medium");
    setFavorite(Boolean(next.favorite));
    setTab("meaning");
    setShown(new Set());
  }

  async function listen(text: string) {
    if (!text) return;
    try {
      setPlaying(text);
      await playFrenchAudio(text, {
        source: { title: "Carte de mot" },
        customSettings: { speed },
        onSpeedChange: setSpeed,
        onEnded: () => setPlaying(null),
        onStop: () => setPlaying(null),
        onError: () => setPlaying(null),
      });
    } catch {
      setPlaying(null);
    }
  }
  function cycleSpeed() {
    const next = speeds[(speeds.findIndex((value) => Math.abs(value - speed) < 0.05) + 1) % speeds.length];
    saveAudioSettings({ speed: next });
    setSpeed(next);
  }

  async function saveControls(change: Record<string, unknown>) {
    if (activeWord.id.startsWith("family-preview:")) return;
    try {
      const response = await fetch("/api/vocabulary/status", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ id: activeWord.id, ...change }),
      });
      if (!response.ok) throw new Error((await response.text()) || "La mise à jour a échoué.");
      if (activeWord.id === rootWord.id) setRootWord((current) => ({ ...current, ...change }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La mise à jour a échoué.");
    }
  }

  async function removeWord() {
    if (
      !(await confirm({
        title: `Supprimer « ${activeWord.french} » ?`,
        message: "Cette fiche sera retirée de votre vocabulaire.",
        confirmLabel: "Supprimer la fiche",
        destructive: true,
      }))
    )
      return;
    setBusy(true);
    setError("");
    try {
      const response = await fetch(`/api/vocabulary/${encodeURIComponent(activeWord.id)}`, { method: "DELETE" });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error || "Impossible de supprimer ce mot.");
      onDeleted?.();
      onClose?.();
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de supprimer ce mot.");
    } finally {
      setBusy(false);
    }
  }

  async function saveFamilyPreview() {
    setBusy(true);
    try {
      const result = await post("/api/vocabulary/family/save", {
        details: activeWord.details,
        parentId: rootWord.id.startsWith("family-preview:") ? undefined : rootWord.id,
      });
      showWord(fromSaved(result.word, parseDetails(result.word.detailsJson) || activeWord.details));
      setRootWord((current) => ({
        ...current,
        ...(current.id.startsWith("family-preview:") && current.french === activeWord.french ? { id: result.word.id } : {}),
        details: current.details
          ? {
              ...current.details,
              familyPreviews: current.details.familyPreviews.map((preview) =>
                preview.french === activeWord.french ? { ...preview, entryId: result.word.id } : preview,
              ),
            }
          : null,
      }));
      router.refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible d’enregistrer.");
    } finally {
      setBusy(false);
    }
  }

  /** Look up a clicked word: the saved cards first, so no AI is spent on a word already there. */
  async function openWord(query: string, partOfSpeech?: string, family = false) {
    if (!query || (query.toLowerCase() === activeWord.french.toLowerCase() && (!partOfSpeech || partOfSpeech === activeWord.partOfSpeech))) return;
    if (family && query === rootWord.french) return showWord(rootWord);
    const preview = rootWord.details?.familyPreviews?.find(
      (item) => item.french.toLocaleLowerCase("fr") === query.toLocaleLowerCase("fr") && (!partOfSpeech || item.partOfSpeech === partOfSpeech),
    );
    if (preview) {
      if (preview.entryId) {
        const response = await fetch(`/api/vocabulary/${encodeURIComponent(preview.entryId)}`);
        if (response.ok) {
          const saved = await response.json();
          if (saved.id) return showWord(fromSaved(saved, parseDetails(saved.detailsJson)));
        }
      }
      const details = { ...preview.details, familyPreviews: [] } as WordDetails;
      return showWord({
        id: `family-preview:${preview.french}`,
        french: details.french,
        english: details.english,
        definitionFrench: details.definitionFrench,
        grammarFrench: details.grammarFrench,
        partOfSpeech: details.partOfSpeech,
        cefrLevel: details.cefrLevel,
        notes: details.notes,
        contextSentence: details.examples[0]?.french || null,
        learned: false,
        repetitions: 0,
        details,
      });
    }
    setLoadingWord(true);
    setError("");
    try {
      let result;
      if (family) {
        const response = await fetch(`/api/vocabulary/search?query=${encodeURIComponent(query)}&partOfSpeech=${encodeURIComponent(partOfSpeech || "")}`);
        if (!response.ok) throw new Error("Impossible de consulter cette fiche.");
        result = await response.json();
        if (!result.word || !result.word.saved) throw new Error("Actualisez la fiche d’origine pour préparer cet aperçu de famille.");
      } else {
        result = await post("/api/vocabulary/search", {
          query,
          partOfSpeech,
          level: activeWord.cefrLevel || "B1",
          provider: provider === "manual" ? "gemini" : provider,
        });
      }
      if (result.word) {
        if (!family) setHistory((previous) => [...previous, activeWord]);
        showWord(fromSaved(result.word, parseDetails(result.word.detailsJson)));
      }
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Impossible de charger la fiche.");
    } finally {
      setLoadingWord(false);
    }
  }
  function goBack() {
    const previous = history[history.length - 1];
    if (!previous) return;
    setHistory((list) => list.slice(0, -1));
    showWord(previous);
  }

  function applyDetails(details: WordDetails) {
    const fields = { english: details.english, definitionFrench: details.definitionFrench, grammarFrench: details.grammarFrench, details };
    if (activeWord.id === rootWord.id) setRootWord((current) => ({ ...current, ...fields }));
    setActiveWord((current) => ({
      ...current,
      ...fields,
      partOfSpeech: details.partOfSpeech,
      notes: details.notes,
      contextSentence: details.examples?.[0]?.french || current.contextSentence,
    }));
    setDetailsSerial((serial) => serial + 1);
    setTab("meaning");
  }

  async function translate(text: string, key: string) {
    if (translations[key]) return;
    setTranslating(key);
    try {
      const result = await withSessionAI<{ translation: string }>(sessionAIKey("word-card-translation", provider, text), () =>
        post<{ translation: string }>("/api/vocabulary/translate", { text, provider }),
      );
      if (result.translation) setTranslations((previous) => ({ ...previous, [key]: result.translation }));
    } catch {
    } finally {
      setTranslating("");
    }
  }
  /** A translation the learner reveals: the saved one, or one asked for the first time it is opened. */
  function translateButton(key: string, text: string, saved?: string) {
    return (
      <ControlButton
        variant="icon"
        size="inline"
        tooltip="Voir la traduction"
        aria-pressed={shown.has(key)}
        style={tint("var(--word-action-translate)")}
        onClick={() => {
          if (!shown.has(key) && !saved) void translate(text, key);
          setShown((was) => {
            const next = new Set(was);
            if (!next.delete(key)) next.add(key);
            return next;
          });
        }}
      >
        <TranslateIcon size={iconSize.sm} />
      </ControlButton>
    );
  }
  const translation = (key: string, saved?: string) =>
    shown.has(key) && (
      <p className={`${s.english} motion-fade-in`} lang="en">
        {saved || translations[key] || (translating === key ? "Traduction en cours…" : "Traduction indisponible.")}
      </p>
    );
  const listenButton = (text: string, label: string) => (
    <ControlButton variant="icon" size="inline" tooltip={label} onClick={() => void listen(text)}>
      {playing === text ? <SoundBars /> : <ListenIcon size={iconSize.sm} />}
    </ControlButton>
  );
  const text = (value: string) => <InteractiveText text={value} targetWord={activeWord.french} targetWordForms={forms} onWordClick={(clicked) => void openWord(clicked)} />;

  const context: WordCardNextContext = {
    word: activeWord,
    root: rootWord,
    details: d,
    forms,
    playing,
    listen: (value) => void listen(value),
    open: (query, partOfSpeech, family) => void openWord(query, partOfSpeech, family),
    busy: loadingWord,
    onTagClick,
    setError,
  };

  const tabs: { id: Tab; label: string; icon: ReactNode }[] = [
    { id: "meaning", label: "Sens", icon: <LessonIcon size={iconSize.md} /> },
    { id: "examples", label: "Exemples", icon: <PhrasesIcon size={iconSize.md} /> },
    { id: "relations", label: "Relations", icon: <WordFamilyIcon size={iconSize.md} /> },
    { id: "forms", label: isVerb ? "Conjugaison" : "Grammaire", icon: <TableIcon size={iconSize.md} /> },
    { id: "practice", label: "Pratiquer", icon: <AskPracticeIcon size={iconSize.md} /> },
  ];
  const rank = frequencyRank(activeWord.french);
  const frequency = rank ? frequencyLabel(rank) : d?.usageFrequency ? estimates[d.usageFrequency] : "";
  const example =
    d?.examples?.find((item) => item.french !== activeWord.contextSentence && item.french.length <= 350 && item.english?.trim()) ||
    d?.examples?.find((item) => item.french.length <= 350);
  const sentence = example?.french || (activeWord.contextSentence && activeWord.contextSentence.length <= 350 ? activeWord.contextSentence : "");
  const tags = d?.tags || [];
  const size = headword.length <= 11 ? "short" : headword.length <= 18 ? "medium" : "long";

  return (
    <Surface as="article" material="panel" padding="none" className={s.card} data-expanded={expanded || undefined} aria-label={`Fiche du mot ${headword}`}>
      {history.length > 0 && (
        <div>
          <ControlButton variant="quiet" size="comfortable" tooltip="Revenir au mot précédent" icon={<BackIcon size={iconSize.md} />} onClick={goBack}>
            Retour à « {history[history.length - 1].french} »
          </ControlButton>
        </div>
      )}
      <header className={s.top}>
        <div className={s.meta}>
          <span className={s.tag}>{activeWord.cefrLevel}</span>
          {activeWord.partOfSpeech && <span className={`${s.tag} ${s.tagTint}`}>{activeWord.partOfSpeech}</span>}
          {frequency && (
            <Popover
              label="Fréquence d’usage"
              align="start"
              trigger={(props) => (
                <SurfaceButton {...props} className={s.tag} aria-label={`Fréquence d’usage : ${frequency}. Afficher les repères`}>
                  {frequency}
                </SurfaceButton>
              )}
            >
              <div className={s.info}>
                <span className={s.infoTitle}>{rank ? "Classement du catalogue de l’application" : "Estimation lexicale de l’IA"}</span>
                <p>
                  {rank
                    ? `Rang ${rank.toLocaleString("fr-FR")} dans le catalogue de fréquence de l’application. Un rang plus bas indique un mot plus fréquent dans cette source.`
                    : "Repère qualitatif estimé par l’IA, sans rang de corpus disponible."}
                </p>
                <p>Échelle : peu fréquent → courant → fréquent → très fréquent. La fréquence dépend du contexte et ne mesure pas la difficulté.</p>
              </div>
            </Popover>
          )}
          {d?.register && d.register !== "courant" && <span className={s.tag}>{d.register}</span>}
        </div>
        <div className={s.set} role="group" aria-label="Statut du mot">
          <span className={s.setLabel}>Statut</span>
          {statuses.map(([id, label]) => {
            const Icon = learningStatusIcons[id];
            return (
              <ControlButton
                key={id}
                variant="icon"
                tooltip={label}
                className={s.dot}
                aria-pressed={status === id}
                style={tint(wordStatusTone[id])}
                onClick={() => {
                  setStatus(id);
                  void saveControls({ status: id });
                }}
              >
                <Icon size={iconSize.md} />
              </ControlButton>
            );
          })}
        </div>
        <div className={s.set} role="group" aria-label="Difficulté du mot">
          <span className={s.setLabel}>Difficulté</span>
          {difficulties.map(([id, label, Icon]) => (
            <ControlButton
              key={id}
              variant="icon"
              tooltip={label}
              className={s.dot}
              aria-pressed={difficulty === id}
              style={tint("var(--skill-writing)")}
              onClick={() => {
                setDifficulty(id);
                void saveControls({ difficulty: id });
              }}
            >
              <Icon size={iconSize.md} />
            </ControlButton>
          ))}
        </div>
        <div className={s.set}>
          {!unsaved && <WordCardNextLists key={activeWord.id} wordId={activeWord.id} word={activeWord.french} />}
          <ControlButton
            variant="icon"
            tooltip={favorite ? "Retirer des favoris" : "Ajouter aux favoris"}
            className={`${s.dot} ${s.star}`}
            aria-pressed={favorite}
            disabled={unsaved}
            style={tint("var(--tone-sand)")}
            onClick={() => {
              setFavorite(!favorite);
              void saveControls({ favorite: !favorite });
            }}
          >
            <FavoriteIcon size={iconSize.lg} fill={favorite ? "currentColor" : "none"} />
          </ControlButton>
          <ControlGroup aria-label="Actions de la fiche">
            <Popover
              label="Autres actions"
              kind="menu"
              trigger={(props) => (
                <ControlButton variant="icon" tooltip="Autres actions" {...props}>
                  <MoreActionsIcon size={iconSize.md} />
                </ControlButton>
              )}
            >
              {(close) => (
                <>
                  <MenuItem icon={<SpeedIcon size={iconSize.md} />} onClick={cycleSpeed}>
                    Vitesse de lecture : {speed.toFixed(2).replace(".", ",")}×
                  </MenuItem>
                  <MenuItem
                    danger
                    disabled={busy || unsaved}
                    icon={<DeleteIcon size={iconSize.md} />}
                    onClick={() => {
                      close();
                      void removeWord();
                    }}
                  >
                    Supprimer la fiche
                  </MenuItem>
                </>
              )}
            </Popover>
            {onToggleExpand && (
              <ControlButton variant="icon" tooltip={expanded ? "Réduire la fiche" : "Agrandir la fiche"} aria-pressed={expanded} onClick={onToggleExpand}>
                {expanded ? <MinimizeIcon size={iconSize.md} /> : <ExpandIcon size={iconSize.md} />}
              </ControlButton>
            )}
            {onClose && (
              <ControlButton variant="icon" tooltip="Fermer la fiche" onClick={onClose}>
                <CloseIcon size={iconSize.md} />
              </ControlButton>
            )}
          </ControlGroup>
        </div>
      </header>

      <div className={s.hero}>
        <h2 className={s.word} data-size={size} lang="fr" aria-label={headword}>
          <AnimatedWord key={activeWord.id} text={headword} lit={playing === activeWord.french} />
        </h2>
        <ControlButton variant="icon" size="hero" tooltip="Écouter la prononciation" className={s.listen} onClick={() => void listen(activeWord.french)}>
          {playing === activeWord.french ? <SoundBars /> : <ListenIcon size={iconSize.xl} />}
        </ControlButton>
        <div className={s.gloss}>
          <span className={s.pronunciation} aria-label="Prononciation" data-mode={mode}>
            <PronunciationText word={activeWord.french} ipa={d?.pronunciation} simplified={d?.pronunciationSimple} />
          </span>
          <span lang="en">{activeWord.english}</span>
        </div>
      </div>
      {loadingWord && (
        <p className={s.loading} role="status">
          <LoadingIcon size={iconSize.sm} className="spin" />
          Chargement de la fiche…
        </p>
      )}
      {formAnalysis && activeWord.id === word.id && <WordFormAnalysis analysis={formAnalysis} />}

      <Tabs className={s.tabs} label="Contenu de la fiche" idPrefix="word-next" items={tabs} value={tab} onChange={setTab} />

      <div className={`${s.panel} motion-fade-in`} key={`${activeWord.id}-${tab}`} role="tabpanel" id={`word-next-panel-${tab}`} aria-labelledby={`word-next-tab-${tab}`}>
        {tab === "meaning" && (
          <div className={s.meaning}>
            <div className={s.stack}>
              <p className={s.lead} lang="fr">
                {text(d?.definitionFrench || activeWord.definitionFrench || activeWord.notes || "Cette fiche n’a pas encore de définition.")}
              </p>
              {(d?.grammarFrench || activeWord.grammarFrench) && <p className={s.body}>{text(d?.grammarFrench || activeWord.grammarFrench || "")}</p>}
              {sentence && (
                <div className={s.context}>
                  <p className={s.sentence} lang="fr">
                    {text(sentence)}
                  </p>
                  <span className={s.tools}>
                    {listenButton(sentence, "Écouter la phrase")}
                    {translateButton("context", sentence, example?.english)}
                  </span>
                  {translation("context", example?.english)}
                </div>
              )}
              {tags.length > 0 && (
                <div className={s.themes} role="group" aria-label="Thèmes">
                  {tags.map((theme) => (
                    <SurfaceButton key={theme} className={s.theme} title={`Catégorie : ${theme}`} onClick={() => onTagClick?.(theme)}>
                      <KeywordIcon size={iconSize.xs} aria-hidden="true" />
                      {theme}
                    </SurfaceButton>
                  ))}
                </div>
              )}
            </div>
            <aside className={s.stack}>
              <dl className={s.facts}>
                <div>
                  <dt>Registre</dt>
                  <dd>{d?.register || "courant"}</dd>
                </div>
                {d?.gender && d.gender !== "sans objet" && (
                  <div>
                    <dt>Genre</dt>
                    <dd>{d.gender}</dd>
                  </div>
                )}
                {d?.plural && (
                  <div>
                    <dt>Pluriel</dt>
                    <dd>{d.plural}</dd>
                  </div>
                )}
              </dl>
              {d?.commonMistake && (
                <div className={s.trap}>
                  <div className={s.trapHead}>
                    <IconMark tint={wordStatusTone.review} size="small">
                      <TrapIcon size={iconSize.sm} />
                    </IconMark>
                    <span className={s.trapTitle}>Piège à éviter</span>
                    {translateButton("trap", d.commonMistake, d.commonMistakeEnglish)}
                  </div>
                  <p className={s.body}>{text(d.commonMistake)}</p>
                  {translation("trap", d.commonMistakeEnglish)}
                </div>
              )}
            </aside>
          </div>
        )}

        {tab === "examples" && <WordCardNextExamples context={context} unsaved={unsaved} />}
        {tab === "relations" && <Relations context={context} onDetails={applyDetails} />}
        {tab === "forms" && (isVerb ? <Conjugation context={context} /> : <Grammar context={context} />)}
        {tab === "practice" && <WordCardNextPractice key={`${activeWord.id}-${detailsSerial}`} context={context} />}
      </div>

      <footer className={s.foot}>
        {!unsaved && <WordEnrichment id={activeWord.id} regenerate={Boolean(d)} compact onComplete={(details) => applyDetails(details as WordDetails)} />}
        {unsaved ? (
          <ControlButton variant="primary" size="comfortable" disabled={busy} icon={busy ? <LoadingIcon size={iconSize.md} className="spin" /> : <SaveWordIcon size={iconSize.md} />} onClick={() => void saveFamilyPreview()}>
            Enregistrer ce mot
          </ControlButton>
        ) : (
          <ControlLink href="/flashcards" variant="primary" size="comfortable" icon={<RevisionIcon size={iconSize.md} />}>
            Réviser
          </ControlLink>
        )}
      </footer>
      <ErrorMessage message={error} report="Word card" />
      {confirmDialog}
    </Surface>
  );
}
