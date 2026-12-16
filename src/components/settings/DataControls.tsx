// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import FilePicker from "@/components/ui/FilePicker";
import SettingsPanel, { SettingNote, SettingRow, SettingRows } from "@/components/ui/SettingsPanel";
import Chip, { ChipRow } from "@/components/ui/Chip";
import TextField from "@/components/ui/TextField";
import {
  ArchiveIcon,
  CancelIcon,
  ConversationIcon,
  DataIcon,
  DeleteIcon,
  DownloadIcon,
  EditIcon,
  HistoryIcon,
  LearningIcon,
  LessonIcon,
  ListenIcon,
  NewsIcon,
  NoteIcon,
  PlannerIcon,
  RecordIcon,
  RefreshIcon,
  RestartIcon,
  RuleIcon,
  SaveIcon,
  SettingsIcon,
  TranslateIcon,
  UploadIcon,
  iconSize,
} from "@/components/ui/icons";
import stats from "./DataSectionStats.module.css";
import { useSettingsLanguage } from "./useSettingsLanguage";
import { localResetMatches, resetGroups } from "@/lib/data-reset-catalog";
import styles from "./DataControls.module.css";
import StarterPackPanel from "./StarterPackPanel";
import DataSectionStats from "./DataSectionStats";
import type { DataStatistics } from "@/lib/data-statistics";

const sectionAppearance: Record<
  string,
  { icon: typeof ArchiveIcon }
> = {
  "text-analysis": { icon: NoteIcon },
  lessons: { icon: LessonIcon },
  vocabulary: { icon: TranslateIcon },
  grammar: { icon: RuleIcon },
  daily: { icon: ConversationIcon },
  reading: { icon: LessonIcon },
  listening: { icon: ListenIcon },
  writing: { icon: EditIcon },
  speaking: { icon: RecordIcon },
  exams: { icon: LearningIcon },
  revision: { icon: HistoryIcon },
  planner: { icon: PlannerIcon },
  news: { icon: NewsIcon },
  tutor: { icon: ConversationIcon },
  preferences: { icon: SettingsIcon },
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
    icon: typeof ArchiveIcon;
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
    icon: ArchiveIcon,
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
    icon: HistoryIcon,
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
    icon: PlannerIcon,
    counts: (c) => c.plans + c.planDays + c.streaks,
  },
  "easy-news": {
    fr: "Actualités faciles",
    en: "Easy News",
    descriptionFr:
      "Éditions, articles, résumés du jour, analyses, fiches de vocabulaire et progression des actualités.",
    descriptionEn:
      "Editions, articles, daily summaries, analyses, vocabulary packs, and news progress.",
    icon: NewsIcon,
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
    icon: DeleteIcon,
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
    icon: RestartIcon,
    counts: () => 0,
  };
  for (const [id, fr, en, descriptionFr, descriptionEn] of group.actions) {
    labels[id] = {
      fr,
      en,
      descriptionFr,
      descriptionEn,
      icon: RestartIcon,
      counts: () => 0,
    };
  }
}

export default function DataControls() {
  const language = useSettingsLanguage();
  const en = language === "en";
  const [counts, setCounts] = useState<Counts | null>(null);
  const [resetAll, setResetAll] = useState(false);
  const { confirm, confirmDialog } = useConfirmDialog();
  const [confirmation, setConfirmation] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [selectedGroup, setSelectedGroup] = useState<string>(resetGroups[0].id);
  const group = resetGroups.find((item) => item.id === selectedGroup)!;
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
        type: "application/vnd.frenchpace.backup+json",
      });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `frenchpace-backup-${new Date().toISOString().slice(0, 10)}.frenchpace`;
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
  async function chooseRestore(file: File): Promise<ArchiveFile | null> {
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
            ? "Choose a supported FrenchPace portable backup."
            : "Choisissez une sauvegarde portable FrenchPace prise en charge.",
        );
      return parsed as ArchiveFile;
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Invalid backup archive.",
      );
      return null;
    }
  }
  async function restore(restoreFile: ArchiveFile) {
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
  async function reset(scope: Scope) {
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
  async function askScope(next: Scope) {
    const yes = await confirm({
      title: en ? `Clear ${labels[next].en.toLowerCase()}?` : `Effacer ${labels[next].fr.toLowerCase()} ?`,
      message: en ? labels[next].descriptionEn : labels[next].descriptionFr,
      confirmLabel: en ? "Confirm deletion" : "Confirmer la suppression",
      cancelLabel: en ? "Cancel" : "Annuler",
      destructive: true,
      choiceLabel: en ? "Confirm your choice" : "Confirmer votre choix",
    });
    if (yes) await reset(next);
  }
  async function askRestore(file: File | null) {
    if (!file) return;
    const parsed = await chooseRestore(file);
    if (!parsed) return;
    const yes = await confirm({
      title: en ? "Replace current data?" : "Remplacer les données actuelles ?",
      message: en
        ? "This replaces all learning records and uploaded audio with the contents of this archive. This cannot be undone."
        : "Cette action remplace toutes les données d’apprentissage et tous les fichiers audio par le contenu de cette sauvegarde. Elle est irréversible.",
      confirmLabel: en ? "Replace data" : "Remplacer les données",
      cancelLabel: en ? "Cancel" : "Annuler",
      destructive: true,
      choiceLabel: en ? "Confirm your choice" : "Confirmer votre choix",
    });
    if (yes) await restore(parsed);
  }
  const word = en ? "RESET" : "EFFACER";
  const closeAll = () => {
    setResetAll(false);
    setConfirmation("");
  };
  const total = (n: number, fr: string, english: string) => ({
    key: fr,
    value: n.toLocaleString(en ? "en-US" : "fr-FR"),
    label: en ? english : fr,
  });
  const summary = counts
    ? [
        total(counts.lessons, "leçons", "lessons"),
        total(counts.words, "mots", "words"),
        total(counts.grammar, "notions de grammaire", "grammar topics"),
        total(counts.revisionSessions, "séances de révision", "revision sessions"),
        total(counts.conversationAttempts, "tentatives Daily French", "Daily French attempts"),
        total(counts.writingAnswers + counts.speakingAnswers, "résultats écrits et oraux", "writing and speaking results"),
        total(counts.plans, "plans", "plans"),
        {
          ...total(counts.audioFiles, "fichiers audio", "audio files"),
          label: `${en ? "audio files" : "fichiers audio"}${counts.audioFiles > 0 ? ` · ${formatBytes(counts.audioBytes)}` : ""}`,
        },
      ]
    : [];
  return (
    <>
      <SettingsPanel
      icon={<SaveIcon size={iconSize.md} />}
        title={en ? "Portable backup" : "Sauvegarde portable"}
        meta={
          en
            ? "Everything you learned and planned, without API keys."
            : "Tout votre apprentissage et vos plans, sans les clés API."
        }
      >
        <SettingRow
          icon={<DownloadIcon size={iconSize.md} />}
          label={en ? "Download a backup" : "Télécharger une sauvegarde"}
          meta={en ? "A .frenchpace file you can keep anywhere." : "Un fichier .frenchpace à garder où vous voulez."}
          control={
            <ControlButton
              size="row"
              variant="primary"
              icon={<DownloadIcon size={iconSize.md} />}
              onClick={() => void backup()}
              disabled={busy}
            >
              {en ? "Download backup" : "Télécharger la sauvegarde"}
            </ControlButton>
          }
        />
        <SettingRow
          icon={<UploadIcon size={iconSize.md} />}
          label={en ? "Restore a backup" : "Restaurer une sauvegarde"}
          meta={
            en
              ? "FrenchPace portable backups, versions 1 to 6. Older raw .db files are not supported."
              : "Sauvegardes portables FrenchPace, versions 1 à 6. Les anciens fichiers .db bruts ne sont pas pris en charge."
          }
          control={
            <FilePicker
              file={null}
              onFile={(file) => void askRestore(file)}
              // Backups made before the rename (.frenchprep) still restore.
              accept=".frenchpace,.frenchprep,application/json"
              label={en ? "Restore backup" : "Restaurer une sauvegarde"}
              inputLabel={en ? "Backup file" : "Fichier de sauvegarde"}
              icon={<UploadIcon size={iconSize.md} />}
              size="row"
              disabled={busy}
            />
          }
        />
        {message && <SettingNote role="status">{message}</SettingNote>}
      </SettingsPanel>
      <StarterPackPanel en={en} />
      <SettingsPanel
      icon={<DataIcon size={iconSize.md} />}
        title={en ? "What is stored here" : "Données enregistrées ici"}
        meta={
          en
            ? "Live counts from this device."
            : "Comptages en direct, sur cet appareil."
        }
        actions={
          <ControlButton
            variant="icon"
            tooltip={en ? "Refresh statistics" : "Actualiser les statistiques"}
            disabled={busy}
            onClick={() => void refresh()}
          >
            <RefreshIcon size={iconSize.md} />
          </ControlButton>
        }
      >
        {counts ? (
          <dl className={stats.metrics}>
            {summary.map((item) => (
              <div className={stats.metric} key={item.key}>
                <dt className={stats.value}>{item.value}</dt>
                <dd className={stats.label}>{item.label}</dd>
              </div>
            ))}
          </dl>
        ) : (
          <SettingNote role="status">{en ? "Loading statistics…" : "Chargement des statistiques…"}</SettingNote>
        )}
      </SettingsPanel>
      <SettingsPanel
      icon={<RestartIcon size={iconSize.md} />}
        title={en ? "Reset by app section" : "Réinitialiser par rubrique"}
        meta={
          en
            ? "Linked records go with their content; nothing else changes."
            : "Les données liées partent avec leur contenu ; le reste ne change pas."
        }
      >
        <ChipRow label={en ? "App sections" : "Rubriques de l’application"} className={styles.tabs}>
          {resetGroups.map((item) => {
            const Icon = sectionAppearance[item.id].icon;
            return (
              <Chip
                key={item.id}
                selected={selectedGroup === item.id}
                onClick={() => setSelectedGroup(item.id)}
                icon={<Icon size={iconSize.md} aria-hidden="true" />}
              >
                {en ? item.en : item.fr}
              </Chip>
            );
          })}
        </ChipRow>
        <SettingRows>
          <div role="region" aria-label={en ? group.en : group.fr} className={styles.section}>
            <SettingRow
              label={en ? group.en : group.fr}
              meta={en ? "Choose exactly what to clear." : "Choisissez précisément ce que vous souhaitez effacer."}
              control={
                <ControlButton
                  size="row"
                  variant="danger"
                  icon={<RestartIcon size={iconSize.md} />}
                  disabled={busy}
                  onClick={() => void askScope(`section:${group.id}`)}
                >
                  {en ? "Reset section" : "Réinitialiser la rubrique"}
                </ControlButton>
              }
            />
            {counts ? (
              <DataSectionStats
                section={group.id}
                stats={counts.sectionStats?.[group.id]}
                en={en}
                refreshKey={counts}
                audioFiles={counts.audioFiles}
              />
            ) : (
              <SettingNote role="status">{en ? "Loading statistics…" : "Chargement des statistiques…"}</SettingNote>
            )}
            {group.actions.map(([id, fr, english, descriptionFr, descriptionEn]) => (
              <SettingRow
                key={id}
                label={en ? english : fr}
                meta={en ? descriptionEn : descriptionFr}
                control={
                  <ControlButton
                    size="row"
                    variant="secondary"
                    icon={<RestartIcon size={iconSize.md} />}
                    disabled={busy}
                    onClick={() => void askScope(id)}
                    aria-label={`${en ? "Reset" : "Réinitialiser"} : ${en ? english : fr}`}
                  >
                    {en ? "Reset" : "Réinitialiser"}
                  </ControlButton>
                }
              />
            ))}
          </div>
        </SettingRows>
      </SettingsPanel>
      <SettingsPanel
      icon={<DeleteIcon size={iconSize.md} />} title={en ? labels.all.en : labels.all.fr} meta={en ? labels.all.descriptionEn : labels.all.descriptionFr}>
        <SettingRow
          label={en ? "Start again from nothing" : "Repartir de zéro"}
          meta={en ? "AI connections are kept." : "Les connexions IA sont conservées."}
          control={
            <ControlButton
              size="row"
              variant="danger"
              icon={<DeleteIcon size={iconSize.md} />}
              onClick={() => setResetAll(true)}
            >
              {en ? "Reset everything" : "Tout réinitialiser"}
            </ControlButton>
          }
        />
      </SettingsPanel>
      <Dialog
        open={resetAll}
        onClose={closeAll}
        role="alertdialog"
        size="small"
        icon={<DeleteIcon size={iconSize.lg} />}
        title={en ? "Reset FrenchPace completely?" : "Tout réinitialiser ?"}
        description={
          en
            ? "All learning data, history, plans, uploaded audio and local preferences will be removed. AI credentials are kept."
            : "Toutes les données d’apprentissage, l’historique, les plans, les fichiers audio et les préférences locales seront supprimés. Les connexions IA seront conservées."
        }
        actions={
          <>
            <ControlButton size="comfortable" variant="secondary" icon={<CancelIcon size={iconSize.md} />} onClick={closeAll}>
              {en ? "Cancel" : "Annuler"}
            </ControlButton>
            <ControlButton
              size="comfortable"
              variant="danger"
              icon={<DeleteIcon size={iconSize.md} />}
              disabled={busy || confirmation !== word}
              onClick={() => {
                closeAll();
                void reset("all");
              }}
            >
              {en ? "Confirm deletion" : "Confirmer la suppression"}
            </ControlButton>
          </>
        }
      >
        <TextField
          label={en ? "Type RESET to continue" : "Tapez EFFACER pour continuer"}
          value={confirmation}
          onChange={(event) => setConfirmation(event.target.value)}
          autoFocus
        />
      </Dialog>
      {confirmDialog}
    </>
  );
}
