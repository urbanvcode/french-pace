"use client";

import {
  Archive,
  CalendarDays,
  Check,
  Download,
  History,
  Newspaper,
  RotateCcw,
  ShieldCheck,
  Trash2,
  Upload,
  BookOpen,
  Languages,
  SpellCheck,
  MessageCircle,
  Headphones,
  PenLine,
  Mic,
  GraduationCap,
  BotMessageSquare,
  Settings2,
  List,
  Layers,
  TrendingUp,
  FileText,
  StickyNote,
  ClipboardCheck,
  AudioLines,
} from "lucide-react";
import {
  ChangeEvent,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { skillColors } from "@/lib/skill-appearance";
import { useSettingsLanguage } from "./useSettingsLanguage";
import { localResetMatches, resetGroups } from "@/lib/data-reset-catalog";
import styles from "./DataControls.module.css";
import DataSectionStats from "./DataSectionStats";
import type { DataStatistics } from "@/lib/data-statistics";

const sectionAppearance: Record<
  string,
  { icon: typeof Archive; color: string }
> = {
  "text-analysis": { icon: FileText, color: "var(--green)" },
  lessons: { icon: BookOpen, color: "var(--green)" },
  vocabulary: { icon: Languages, color: skillColors.vocabulary },
  grammar: { icon: SpellCheck, color: skillColors.grammar },
  daily: { icon: MessageCircle, color: skillColors["daily-french"] },
  reading: { icon: BookOpen, color: skillColors.reading },
  listening: { icon: Headphones, color: skillColors.listening },
  writing: { icon: PenLine, color: skillColors.writing },
  speaking: { icon: Mic, color: skillColors.speaking },
  exams: { icon: GraduationCap, color: "var(--green)" },
  revision: { icon: History, color: "var(--green)" },
  planner: { icon: CalendarDays, color: "var(--green)" },
  news: { icon: Newspaper, color: "var(--green)" },
  tutor: { icon: BotMessageSquare, color: "var(--green)" },
  preferences: { icon: Settings2, color: "var(--green)" },
};
const actionIcons: Record<string, typeof Archive> = {
  "lesson-notes": StickyNote,
  "vocabulary-progress": TrendingUp,
  "vocabulary-lists": List,
  "vocabulary-packs": Layers,
  essentials: GraduationCap,
  "exercise-studio": ClipboardCheck,
  "grammar-exercises": ClipboardCheck,
  "grammar-progress": History,
  "daily-attempts": History,
  "reading-history": History,
  "listening-history": History,
  "writing-drafts": FileText,
  "writing-results": ClipboardCheck,
  "speaking-results": ClipboardCheck,
  "speaking-local": MessageCircle,
  "exam-attempts": ClipboardCheck,
  "review-logs": List,
  "planner-progress": TrendingUp,
  "planner-notes": StickyNote,
  "news-analysis": FileText,
  "news-progress": TrendingUp,
  audio: AudioLines,
};

type Counts = {
  sectionStats: DataStatistics;
  lessons: number;
  sentences: number;
  words: number;
  writing: number;
  writingAnswers: number;
  grammar: number;
  grammarExercises: number;
  conversations: number;
  conversationAttempts: number;
  speakingPrompts: number;
  speakingAnswers: number;
  quizzes: number;
  revisionSessions: number;
  revisionAnswers: number;
  reviewEvents: number;
  essentials: number;
  plans: number;
  planDays: number;
  streaks: number;
  connectors: number;
  quizQuestions: number;
  dailyWordSets: number;
  vocabularyPacks: number;
  newsEditions: number;
  newsStories: number;
  newsStudyPacks: number;
  newsSimplifications: number;
  newsProgress: number;
  newsDigests: number;
  audioFiles: number;
  audioBytes: number;
};
type Scope = string;
type ArchiveFile = {
  format: string;
  version: number;
  createdAt: string;
  database: Record<string, unknown[]>;
  media: { name: string; contentType?: string; data: string }[];
  preferences: Record<string, string>;
};
const preferenceKeys = [
  "frenchprep:appearance",
  "frenchprep:learning-preferences",
  "frenchprep:settings-language",
  "frenchprep_audio_settings",
  "frenchprep_asr_settings",
];
const labels: Record<
  Scope,
  {
    fr: string;
    en: string;
    descriptionFr: string;
    descriptionEn: string;
    icon: typeof Archive;
    counts: (c: Counts) => number;
  }
> = {
  "learning-content": {
    fr: "Contenus d’apprentissage",
    en: "Learning content",
    descriptionFr:
      "Leçons, mots, séries, grammaire, conversations, exercices essentiels et fichiers audio associés. Les résultats liés à ces contenus seront aussi supprimés.",
    descriptionEn:
      "Lessons, vocabulary, packs, grammar, conversations, Essentials progress, and uploaded audio. Results tied to this content are removed too.",
    icon: Archive,
    counts: (c) =>
      c.lessons +
      c.sentences +
      c.words +
      c.grammar +
      c.grammarExercises +
      c.conversations +
      c.conversationAttempts +
      c.speakingPrompts +
      c.speakingAnswers +
      c.writing +
      c.writingAnswers +
      c.essentials +
      c.audioFiles +
      c.quizzes +
      c.reviewEvents +
      c.connectors +
      c.quizQuestions +
      c.dailyWordSets +
      c.vocabularyPacks,
  },
  "practice-history": {
    fr: "Historique de pratique",
    en: "Practice history",
    descriptionFr:
      "Séances de révision et réponses, quiz, tentatives Daily French, conversations libres enregistrées sur cet appareil, travaux écrits et oraux évalués, journaux de révision.",
    descriptionEn:
      "Revision sessions and answers, quizzes, Daily French attempts, saved free conversation history on this device, writing and speaking evaluations, and review logs.",
    icon: History,
    counts: (c) =>
      c.revisionSessions +
      c.revisionAnswers +
      c.quizzes +
      c.conversationAttempts +
      c.writingAnswers +
      c.speakingAnswers +
      c.reviewEvents,
  },
  planner: {
    fr: "Planifier",
    en: "Planner",
    descriptionFr:
      "Programmes, activités planifiées, coches de progression et séries d’étude.",
    descriptionEn:
      "Schedules, planned activities, completion marks, and study streaks.",
    icon: CalendarDays,
    counts: (c) => c.plans + c.planDays + c.streaks,
  },
  "easy-news": {
    fr: "Actualités faciles",
    en: "Easy News",
    descriptionFr:
      "Éditions, articles, résumés du jour, analyses, fiches de vocabulaire et progression des actualités.",
    descriptionEn:
      "Editions, articles, daily summaries, analyses, vocabulary packs, and news progress.",
    icon: Newspaper,
    counts: (c) =>
      c.newsEditions +
      c.newsStories +
      c.newsStudyPacks +
      c.newsSimplifications +
      c.newsProgress +
      c.newsDigests,
  },
  all: {
    fr: "Tout réinitialiser",
    en: "Reset everything",
    descriptionFr:
      "Efface tous les contenus, historiques, plans, actualités et préférences locales. Les connexions IA restent configurées.",
    descriptionEn:
      "Erase all learning content, history, plans, Easy News, and local preferences. AI credentials stay configured.",
    icon: Trash2,
    counts: (c) =>
      c.lessons +
      c.sentences +
      c.words +
      c.grammar +
      c.grammarExercises +
      c.conversations +
      c.conversationAttempts +
      c.speakingPrompts +
      c.speakingAnswers +
      c.writing +
      c.writingAnswers +
      c.essentials +
      c.audioFiles +
      c.quizzes +
      c.reviewEvents +
      c.connectors +
      c.quizQuestions +
      c.dailyWordSets +
      c.vocabularyPacks +
      c.revisionSessions +
      c.revisionAnswers +
      c.plans +
      c.planDays +
      c.streaks +
      c.newsEditions +
      c.newsStories +
      c.newsStudyPacks +
      c.newsSimplifications +
      c.newsProgress +
      c.newsDigests,
  },
};

for (const group of resetGroups) {
  labels[`section:${group.id}`] = {
    fr: group.fr,
    en: group.en,
    descriptionFr: group.actions.map((action) => action[3]).join(" "),
    descriptionEn: group.actions.map((action) => action[4]).join(" "),
    icon: RotateCcw,
    counts: () => 0,
  };
  for (const [id, fr, en, descriptionFr, descriptionEn] of group.actions) {
    labels[id] = {
      fr,
      en,
      descriptionFr,
      descriptionEn,
      icon: RotateCcw,
      counts: () => 0,
    };
  }
}

export default function DataControls() {
  const language = useSettingsLanguage();
  const en = language === "en";
  const [counts, setCounts] = useState<Counts | null>(null);
  const [scope, setScope] = useState<Scope | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<string>(resetGroups[0].id);
  const group = resetGroups.find((item) => item.id === selectedGroup)!;
  const appearance = sectionAppearance[group.id];
  const SectionIcon = appearance.icon;
  const [restoreFile, setRestoreFile] = useState<ArchiveFile | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  async function refresh() {
    try {
      const response = await fetch("/api/data", { cache: "no-store" });
      if (!response.ok) throw new Error();
      setCounts(await response.json());
    } catch {
      setMessage(
        en
          ? "Stored data could not be loaded."
          : "Les données enregistrées n’ont pas pu être chargées.",
      );
    }
  }
  useEffect(() => {
    void refresh();
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, []);
  async function backup() {
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/data/backup", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const archive = (await response.json()) as ArchiveFile;
      archive.preferences = {};
      for (const key of preferenceKeys) {
        const value = localStorage.getItem(key);
        if (value !== null) archive.preferences[key] = value;
      }
      const blob = new Blob([JSON.stringify(archive)], {
        type: "application/vnd.frenchprep.backup+json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `frenchprep-backup-${new Date().toISOString().slice(0, 10)}.frenchprep`;
      link.click();
      URL.revokeObjectURL(url);
      setMessage(
        en ? "Portable backup downloaded." : "Sauvegarde portable téléchargée.",
      );
    } catch {
      setMessage(
        en
          ? "The backup could not be created."
          : "La sauvegarde n’a pas pu être créée.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function chooseRestore(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    setMessage("");
    try {
      if (file.size > 130 * 1024 * 1024)
        throw new Error(
          en
            ? "This archive is too large."
            : "Cette archive est trop volumineuse.",
        );
      const parsed = JSON.parse(await file.text());
      if (
        parsed?.format !== "frenchprep-portable-backup" ||
        ![1, 2, 3, 4, 5, 6].includes(parsed?.version) ||
        !parsed?.database ||
        !Array.isArray(parsed?.media) ||
        !parsed?.preferences
      )
        throw new Error(
          en
            ? "Choose a supported FrenchPrep portable backup."
            : "Choisissez une sauvegarde portable FrenchPrep prise en charge.",
        );
      setRestoreFile(parsed as ArchiveFile);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Invalid backup archive.",
      );
    }
  }
  async function restore() {
    if (!restoreFile) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/data/backup", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(restoreFile),
      });
      const result = await response.json();
      if (!response.ok) throw new Error();
      for (const key of preferenceKeys) localStorage.removeItem(key);
      for (const [key, value] of Object.entries(result.preferences || {}))
        if (preferenceKeys.includes(key) && typeof value === "string")
          localStorage.setItem(key, value);
      setRestoreFile(null);
      window.location.reload();
    } catch {
      setMessage(
        en
          ? "The backup is invalid or could not be restored. Your current data was not changed."
          : "La sauvegarde est invalide ou n’a pas pu être restaurée. Vos données actuelles n’ont pas été modifiées.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function reset() {
    if (!scope) return;
    setBusy(true);
    setMessage("");
    try {
      const response = await fetch("/api/data", {
        method: "DELETE",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          scope,
          confirmation:
            scope === "all" && en && confirmation === "RESET"
              ? "EFFACER"
              : confirmation,
        }),
      });
      if (!response.ok) throw new Error();
      const resetGroup = resetGroups.find(
        (item) => `section:${item.id}` === scope,
      );
      const result = await response.json();
      const localScopes = resetGroup
        ? resetGroup.actions.map((action) => action[0])
        : [scope];
      for (const storage of [localStorage, sessionStorage]) {
        for (let index = storage.length - 1; index >= 0; index--) {
          const key = storage.key(index);
          if (
            key &&
            localScopes.some((id) =>
              localResetMatches(id, key, result.localLessonIds || []),
            )
          )
            storage.removeItem(key);
        }
      }
      setMessage(
        en
          ? "The selected category was cleared."
          : "La catégorie sélectionnée a été effacée.",
      );
      setScope(null);
      setConfirmation("");
      await refresh();
      if (localScopes.includes("preferences") || scope === "all")
        window.location.reload();
    } catch {
      setMessage(
        en
          ? "The selected data could not be cleared."
          : "Les données sélectionnées n’ont pas pu être effacées.",
      );
    } finally {
      setBusy(false);
    }
  }
  const formatBytes = (n: number) =>
    n < 1024 * 1024
      ? `${Math.round(n / 1024)} KB`
      : `${(n / 1024 / 1024).toFixed(1)} MB`;
  return (
    <div className="settings-content stack">
      <section className="panel settings-intro">
        <span className="eyebrow">{en ? "YOUR DATA" : "VOS DONNÉES"}</span>
        <h2>
          {en
            ? "Backups and data controls"
            : "Sauvegardes et gestion des données"}
        </h2>
        <p>
          {en
            ? "Create a portable copy, restore a previous copy, or clear one area at a time."
            : "Créez une copie portable, restaurez une sauvegarde ou effacez une catégorie à la fois."}
        </p>
      </section>
      <section className="panel settings-option-section">
        <div className="settings-data-heading">
          <div>
            <h3>{en ? "Portable backup" : "Sauvegarde portable"}</h3>
            <p className="small muted">
              {en
                ? "Includes every learning and planning record, uploaded audio, and non-secret preferences. API keys and sign-in credentials are excluded."
                : "Inclut toutes les données d’apprentissage et de planification, les fichiers audio importés et les préférences non secrètes. Les clés API et identifiants de connexion sont exclus."}
            </p>
          </div>
          <ShieldCheck size={25} />
        </div>
        <div className="row gap-sm settings-backup-actions">
          <button
            className="button primary"
            onClick={() => void backup()}
            disabled={busy}
          >
            <Download size={16} />
            {en ? "Download backup" : "Télécharger la sauvegarde"}
          </button>
          <button
            className="button"
            onClick={() => inputRef.current?.click()}
            disabled={busy}
          >
            <Upload size={16} />
            {en ? "Restore backup" : "Restaurer une sauvegarde"}
          </button>
          <input
            ref={inputRef}
            type="file"
            accept=".frenchprep,application/json"
            hidden
            onChange={(e) => void chooseRestore(e)}
          />
        </div>
        <p className="small muted">
          {en
            ? "Restore accepts FrenchPrep portable backups, versions 1 to 6. Older raw .db files are not supported."
            : "La restauration accepte les sauvegardes portables FrenchPrep, versions 1 à 6. Les anciens fichiers .db bruts ne sont pas pris en charge."}
        </p>
      </section>
      {counts && (
        <section className="panel settings-option-section">
          <h3>{en ? "What is stored here" : "Données enregistrées ici"}</h3>
          <p className="small muted">
            {en
              ? "Live saved-record counts. Revision excludes exam sets, drafts and attempts. Audio includes imported files only."
              : "Comptages des données enregistrées. La révision exclut les séries, brouillons et tentatives d’examen. L’audio compte uniquement les fichiers importés."}
          </p>
          <button
            className={styles.reset}
            disabled={busy}
            onClick={() => void refresh()}
          >
            <RotateCcw size={14} />
            {en ? "Refresh statistics" : "Actualiser les statistiques"}
          </button>
          <div className="settings-data-count-grid">
            <span>
              <b>{counts.lessons}</b>
              {en ? "lessons" : "leçons"}
            </span>
            <span>
              <b>{counts.words}</b>
              {en ? "words" : "mots"}
            </span>
            <span>
              <b>{counts.grammar}</b>
              {en ? "grammar topics" : "notions de grammaire"}
            </span>
            <span>
              <b>{counts.revisionSessions}</b>
              {en ? "revision sessions" : "séances de révision"}
            </span>
            <span>
              <b>{counts.conversationAttempts}</b>
              {en ? "Daily French attempts" : "tentatives Daily French"}
            </span>
            <span>
              <b>{counts.writingAnswers + counts.speakingAnswers}</b>
              {en ? "writing/speaking results" : "résultats écrits/oraux"}
            </span>
            <span>
              <b>{counts.plans}</b>
              {en ? "plans" : "plans"}
            </span>
            <span>
              <b>{counts.audioFiles}</b>
              {en ? "audio files" : "fichiers audio"}
              {counts.audioFiles > 0 && (
                <small>{formatBytes(counts.audioBytes)}</small>
              )}
            </span>
          </div>
        </section>
      )}
      <section className="panel settings-option-section">
        <h3>{en ? "Reset by app section" : "Réinitialiser par rubrique"}</h3>
        <p className="small muted">
          {en
            ? "Linked records are removed with the content they depend on. Other categories remain untouched."
            : "Les données liées sont supprimées avec le contenu dont elles dépendent. Les autres catégories restent intactes."}
        </p>
        <div className={styles.workspace}>
          <div
            className={styles.tabs}
            role="tablist"
            aria-label={en ? "App sections" : "Rubriques de l’application"}
          >
            {resetGroups.map((item) => {
              const Icon = sectionAppearance[item.id].icon;
              return (
                <button
                  key={item.id}
                  role="tab"
                  id={`data-tab-${item.id}`}
                  aria-selected={selectedGroup === item.id}
                  aria-controls={`data-panel-${item.id}`}
                  onClick={() => setSelectedGroup(item.id)}
                  style={
                    {
                      "--section-color": sectionAppearance[item.id].color,
                    } as CSSProperties
                  }
                >
                  <Icon size={16} aria-hidden="true" />
                  {en ? item.en : item.fr}
                </button>
              );
            })}
          </div>
          <div
            className={styles.section}
            role="tabpanel"
            id={`data-panel-${group.id}`}
            aria-labelledby={`data-tab-${group.id}`}
            style={{ "--section-color": appearance.color } as CSSProperties}
          >
            <header className={styles.sectionHeader}>
              <div>
                <span className="eyebrow">
                  {en ? "SELECTED SECTION" : "RUBRIQUE SÉLECTIONNÉE"}
                </span>
                <h3 className={styles.sectionTitle}>
                  <span className={styles.headingIcon}>
                    <SectionIcon size={21} aria-hidden="true" />
                  </span>
                  {en ? group.en : group.fr}
                </h3>
                <p className="small muted">
                  {en
                    ? "Choose exactly what to clear."
                    : "Choisissez précisément ce que vous souhaitez effacer."}
                </p>
              </div>
              <button
                className={styles.sectionReset}
                disabled={busy}
                onClick={() => setScope(`section:${group.id}`)}
              >
                <RotateCcw size={15} />
                {en ? "Reset section" : "Réinitialiser la rubrique"}
              </button>
            </header>
            {counts ? (
              <DataSectionStats
                section={group.id}
                stats={counts.sectionStats?.[group.id]}
                en={en}
                refreshKey={counts}
                audioFiles={counts.audioFiles}
              />
            ) : (
              <p className="small muted">
                {en ? "Loading statistics…" : "Chargement des statistiques…"}
              </p>
            )}
            <div className={styles.actions}>
              {group.actions.map(
                ([id, fr, english, descriptionFr, descriptionEn]) => {
                  const ActionIcon = actionIcons[id] || SectionIcon;
                  return (
                    <article key={id} className={styles.action}>
                      <div className={styles.actionContent}>
                        <span className={styles.actionIcon}>
                          <ActionIcon size={19} aria-hidden="true" />
                        </span>
                        <div>
                          <h4>{en ? english : fr}</h4>
                          <p>{en ? descriptionEn : descriptionFr}</p>
                        </div>
                      </div>
                      <button
                        className={styles.reset}
                        disabled={busy}
                        onClick={() => setScope(id)}
                        aria-label={`${en ? "Reset" : "Réinitialiser"} : ${en ? english : fr}`}
                      >
                        <RotateCcw size={14} />
                        <span>{en ? "Reset" : "Réinitialiser"}</span>
                      </button>
                    </article>
                  );
                },
              )}
            </div>
          </div>
        </div>
      </section>
      <section className="settings-reset-all">
        <div>
          <b>{en ? labels.all.en : labels.all.fr}</b>
          <small>
            {en ? labels.all.descriptionEn : labels.all.descriptionFr}
          </small>
        </div>
        <button className="button danger" onClick={() => setScope("all")}>
          <Trash2 size={16} />
          {en ? "Reset everything" : "Tout réinitialiser"}
        </button>
      </section>
      {message && (
        <p className="notice" role="status">
          {message}
        </p>
      )}
      {(scope || restoreFile) && (
        <div className="modal-backdrop">
          <div
            className="customize-modal settings-confirm-modal"
            role="dialog"
            aria-modal="true"
            aria-label={
              en ? "Confirm data reset" : "Confirmer la réinitialisation"
            }
          >
            <span className="eyebrow">
              {restoreFile
                ? en
                  ? "RESTORE BACKUP"
                  : "RESTAURER UNE SAUVEGARDE"
                : en
                  ? "CONFIRM"
                  : "CONFIRMATION"}
            </span>
            <h2>
              {restoreFile
                ? en
                  ? "Replace current data?"
                  : "Remplacer les données actuelles ?"
                : scope === "all"
                  ? en
                    ? "Reset FrenchPrep completely?"
                    : "Tout réinitialiser ?"
                  : en
                    ? `Clear ${labels[scope!].en.toLowerCase()}?`
                    : `Effacer ${labels[scope!].fr.toLowerCase()} ?`}
            </h2>
            <p className="muted">
              {restoreFile
                ? en
                  ? "This replaces all learning records and uploaded audio with the contents of this archive. This cannot be undone."
                  : "Cette action remplace toutes les données d’apprentissage et tous les fichiers audio par le contenu de cette sauvegarde. Elle est irréversible."
                : scope === "all"
                  ? en
                    ? "All learning data, history, plans, uploaded audio, and local preferences will be removed. AI credentials are preserved."
                    : "Toutes les données d’apprentissage, l’historique, les plans, les fichiers audio et les préférences locales seront supprimés. Les connexions IA seront conservées."
                  : en
                    ? labels[scope!].descriptionEn
                    : labels[scope!].descriptionFr}
            </p>
            {scope === "all" && (
              <label className="field">
                {en ? "Type RESET to continue" : "Tapez EFFACER pour continuer"}
                <input
                  value={confirmation}
                  onChange={(event) => setConfirmation(event.target.value)}
                  autoFocus
                />
              </label>
            )}
            <div className="row between settings-confirm-actions">
              <button
                className="button"
                onClick={() => {
                  setScope(null);
                  setRestoreFile(null);
                  setConfirmation("");
                }}
              >
                {en ? "Cancel" : "Annuler"}
              </button>
              <button
                className={`button ${restoreFile ? "primary" : "danger"}`}
                disabled={
                  busy ||
                  (scope === "all" &&
                    confirmation !== (en ? "RESET" : "EFFACER"))
                }
                onClick={() => void (restoreFile ? restore() : reset())}
              >
                {restoreFile ? (
                  <>
                    <Check size={16} />
                    {en ? "Replace data" : "Remplacer les données"}
                  </>
                ) : (
                  <>
                    <Trash2 size={16} />
                    {en ? "Confirm deletion" : "Confirmer la suppression"}
                  </>
                )}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
