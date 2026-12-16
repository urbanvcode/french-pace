// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type FormEvent } from "react";
import { AddIcon, AiIcon, BackIcon, CorrectIcon, GoIcon, LoadingIcon, WordIcon, iconSize } from "@/components/ui/icons";
import ControlButton from "@/components/ui/ControlButton";
import Chip, { ChipRow } from "@/components/ui/Chip";
import { skillIcons } from "@/components/ui/skill-icons";
import ty from "@/components/ui/Type.module.css";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";
import WordCollectionAction from "@/components/vocabulary/WordCollectionAction";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { WordAddJob } from "@/lib/server/word-add-queue";
import type { SearchItem } from "@/lib/spotlight";
import { post } from "@/components/ui";
import s from "./Spotlight.module.css";

export default function SpotlightCreate({
  item,
  back,
  activate,
  launchLesson,
  onChanged,
}: {
  item: SearchItem;
  back: () => void;
  activate: (item: SearchItem) => void;
  launchLesson: (skill: string, theme: string, level: string) => void;
  onChanged: () => void;
}) {
  const { provider, ready } = useAIProvider();
  const maxLength =
    item.create === "list"
      ? 40
      : item.create === "word"
        ? 100
        : item.create === "series"
          ? 150
          : 180;
  const [topic, setTopic] = useState((item.topic || "").slice(0, maxLength));
  const [level, setLevel] = useState(
    item.level || getLearningPreferences().defaultLevel,
  );
  const [skill, setSkill] = useState<string>(
    item.skill || (item.create === "activity" ? "grammar" : "reading"),
  );
  const [minutes, setMinutes] = useState(15),
    [count, setCount] = useState(5);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [job, setJob] = useState<WordAddJob | null>(null);
  const [done, setDone] = useState<SearchItem | null>(null);
  useEffect(() => {
    const listener = (event: Event) => {
      const jobs = (event as CustomEvent<WordAddJob[]>).detail;
      if (!Array.isArray(jobs)) return;
      setJob((previous) =>
        previous
          ? jobs.find((next) => next.id === previous.id) || previous
          : previous,
      );
    };
    window.addEventListener("frenchprep:word-queue-status", listener);
    return () =>
      window.removeEventListener("frenchprep:word-queue-status", listener);
  }, []);
  useEffect(() => {
    if (job?.saved) {
      setDone({
        id: `word:${job.saved.id}`,
        kind: "word",
        title: job.saved.french,
        description: "Fiche prête dans votre dictionnaire",
        wordId: job.saved.id,
      });
      onChanged();
    }
  }, [job?.saved?.id, onChanged]);
  const descriptions = {
    word: "Gardez ce mot dans votre dictionnaire avec son sens, ses exemples et sa révision.",
    grammar: "Vérifiez le sujet et le niveau avant de générer la leçon.",
    activity:
      "Préparez une activité ciblée. Son contenu sera généré lorsque vous l’ouvrirez dans les activités.",
    series:
      "Générez des fiches autour d’un thème. Les mots déjà connus seront réutilisés lorsque possible.",
    list: "Créez une liste vide, puis ajoutez-y les mots de votre dictionnaire. Aucune génération IA.",
    lesson: "Ouvrez le créateur avec ce thème et ce niveau déjà renseignés.",
  };
  const usesLessonCreator =
    item.create === "lesson" ||
    (item.create === "activity" && ["writing", "speaking"].includes(skill));
  async function submit(event: FormEvent) {
    event.preventDefault();
    if (item.create === "word") {
      const button = (
        event.currentTarget as HTMLFormElement
      ).querySelector<HTMLButtonElement>("[data-word-save]");
      if (button && !button.disabled) button.click();
      return;
    }
    if (busy || done || !topic.trim()) return;
    if (usesLessonCreator) {
      launchLesson(skill, topic.trim(), level);
      return;
    }
    setBusy(true);
    setError("");
    try {
      let result: SearchItem;
      if (item.create === "list") {
        const { list } = await post<{ list: { id: string; name: string } }>(
          "/api/vocabulary/lists",
          { name: topic.trim() },
        );
        result = {
          id: `list:${list.id}`,
          kind: "list",
          title: list.name,
          description: "Liste personnelle créée",
          href: `/vocabulary?mode=dictionary&list=${encodeURIComponent(list.id)}`,
        };
      } else if (item.create === "grammar") {
        const data = await post<{ id: string }>("/api/grammar/generate", {
          concept: topic.trim(),
          level,
          provider,
          lessonType: item.grammarType || "general",
        });
        result = {
          id: `grammar:${data.id}`,
          kind: "grammar",
          skill: "grammar",
          title: topic.trim(),
          description: "Leçon enregistrée",
          href: `/grammar/${encodeURIComponent(data.id)}`,
        };
      } else if (item.create === "series") {
        const data = await post<{ id: string }>("/api/vocabulary/pack", {
          level,
          focus: "theme",
          theme: topic.trim(),
          count,
          provider,
        });
        result = {
          id: `pack:${data.id}`,
          kind: "series",
          title: topic.trim(),
          description: "Série enregistrée",
          href: `/vocabulary?mode=daily&pack=${encodeURIComponent(data.id)}`,
        };
      } else {
        const now = new Date();
        const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
        const data = await post<{ scheduleId: string; activityId: string }>(
          "/api/scheduled-activities/on-demand",
          {
            requestId: crypto.randomUUID(),
            dateKey,
            skill,
            format:
              skill === "reading" || skill === "listening"
                ? skill
                : "interactive",
            level,
            topic: topic.trim(),
            minutes,
          },
        );
        result = {
          id: `activity:${data.activityId}`,
          kind: "activity",
          skill: skill as SearchItem["skill"],
          title: topic.trim(),
          description: "Activité prête à démarrer",
          href: `/flashcards?${new URLSearchParams({ tab: "activities", schedule: data.scheduleId, activity: data.activityId })}`,
        };
      }
      setDone(result);
      onChanged();
      if (item.create === "series" || item.create === "list")
        window.dispatchEvent(new Event("frenchprep:vocabulary-changed"));
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Impossible de terminer. Réessayez.",
      );
    } finally {
      setBusy(false);
    }
  }
  const pending =
    !!job && !done && !["failed", "stopped", "cancelled"].includes(job.status);
  const skills: [string, string][] =
    item.create === "activity"
      ? [
          ["grammar", "Grammaire"],
          ["vocabulary", "Vocabulaire"],
          ["reading", "Lecture"],
          ["listening", "Écoute"],
          ["writing", "Écriture"],
          ["speaking", "Expression orale"],
        ]
      : [
          ["reading", "Lecture"],
          ["listening", "Écoute"],
          ["writing", "Écriture"],
          ["speaking", "Expression orale"],
        ];
  return (
    <section className={s.create} aria-label="Configurer la création">
      <ControlButton
        variant="quiet"
        size="row"
        className={s.backButton}
        disabled={busy}
        icon={<BackIcon size={iconSize.md} />}
        onClick={back}
      >
        Résultats
      </ControlButton>
      <div className={s.createTitle}>
        <span className={`${ty.label} ${s.withIcon}`}>
          <AiIcon size={iconSize.sm} /> À votre mesure
        </span>
        <h2 className={ty.panelTitle}>{item.title}</h2>
        <p className={ty.meta}>
          {usesLessonCreator
            ? "Ouvrez le créateur avec ce thème et ce niveau déjà renseignés."
            : descriptions[item.create!]}
        </p>
      </div>
      {done ? (
        <div className={s.success} role="status">
          <span className={`${ty.body} ${s.withIcon}`}>
            <CorrectIcon size={iconSize.md} className={s.done} />
            {done.title}
          </span>
          <p className={ty.meta}>{done.description}</p>
          <ControlButton
            variant="primary"
            size="comfortable"
            icon={done.wordId ? <WordIcon size={iconSize.md} /> : <GoIcon size={iconSize.md} />}
            onClick={() => activate(done)}
          >
            {done.wordId ? "Ouvrir la fiche ici" : "Ouvrir"}
          </ControlButton>
        </div>
      ) : (
        <form onSubmit={submit} className={s.form}>
          <label className={s.formRow}>
            <span className={ty.label}>
              {item.create === "word"
                ? "Mot ou expression"
                : item.create === "list"
                  ? "Nom de la liste"
                  : "Sujet ou thème"}
            </span>
            <input
              className={s.input}
              required
              autoFocus
              minLength={item.create === "word" || item.create === "list" ? 1 : 2}
              maxLength={maxLength}
              value={topic}
              disabled={busy || pending}
              onChange={(event) => setTopic(event.target.value)}
            />
          </label>
          {item.create !== "word" && item.create !== "list" && (
            <div className={s.formRow}>
              <span className={ty.label}>Niveau</span>
              <ChipRow label="Niveau">
                {["A1", "A2", "B1", "B2", "C1", "C2"].map((value) => (
                  <Chip key={value} selected={level === value} disabled={busy} onClick={() => setLevel(value)}>
                    {value}
                  </Chip>
                ))}
              </ChipRow>
            </div>
          )}
          {(item.create === "activity" || item.create === "lesson") && (
            <div className={s.formRow}>
              <span className={ty.label}>Compétence</span>
              <ChipRow label="Compétence">
                {skills.map(([value, title]) => {
                  const Icon = skillIcons[value as keyof typeof skillIcons];
                  return (
                    <Chip
                      key={value}
                      selected={skill === value}
                      disabled={busy}
                      icon={<Icon size={iconSize.md} />}
                      onClick={() => setSkill(value)}
                    >
                      {title}
                    </Chip>
                  );
                })}
              </ChipRow>
            </div>
          )}
          {item.create === "activity" && !usesLessonCreator && (
            <div className={s.formRow}>
              <span className={ty.label}>Durée</span>
              <ChipRow label="Durée">
                {[5, 10, 15, 20, 30, 45, 60].map((value) => (
                  <Chip key={value} selected={minutes === value} disabled={busy} onClick={() => setMinutes(value)}>
                    {value} min
                  </Chip>
                ))}
              </ChipRow>
            </div>
          )}
          {item.create === "series" && (
            <div className={s.formRow}>
              <span className={ty.label}>Nombre de mots</span>
              <ChipRow label="Nombre de mots">
                {[3, 5, 10, 15, 20].map((value) => (
                  <Chip key={value} selected={count === value} disabled={busy} onClick={() => setCount(value)}>
                    {value}
                  </Chip>
                ))}
              </ChipRow>
            </div>
          )}
          {item.create === "word" ? (
            <>
              {pending && (
                <p className={`${ty.meta} ${s.withIcon}`} role="status">
                  <LoadingIcon className="spin" size={iconSize.md} /> Fiche en
                  préparation. Vous pouvez continuer à utiliser l’application.
                </p>
              )}
              {job?.error && (
                <p role="alert" className={`${ty.body} ${s.error}`}>
                  {job.error}
                </p>
              )}
              <WordCollectionAction
                word={topic.trim()}
                context=""
                disabled={!topic.trim()}
                keepOpen
                control
                pending={pending}
                retryJobId={
                  job && ["failed", "stopped"].includes(job.status)
                    ? job.id
                    : undefined
                }
                onSaved={(word) =>
                  setDone({
                    id: `word:${word.id}`,
                    kind: "word",
                    title: word.french,
                    description: "Fiche prête",
                    wordId: word.id,
                  })
                }
                onQueued={setJob}
              />
            </>
          ) : (
            <ControlButton
              type="submit"
              variant="primary"
              size="comfortable"
              className={s.submit}
              icon={
                busy ? (
                  <LoadingIcon size={iconSize.md} className="spin" />
                ) : usesLessonCreator || item.create === "lesson" ? (
                  <GoIcon size={iconSize.md} />
                ) : item.create === "list" ? (
                  <AddIcon size={iconSize.md} />
                ) : (
                  <AiIcon size={iconSize.md} />
                )
              }
              disabled={
                busy ||
                !topic.trim() ||
                ((item.create === "grammar" || item.create === "series") &&
                  (!ready || provider === "manual"))
              }
            >
              {busy
                ? "Préparation en cours…"
                : usesLessonCreator
                  ? "Ouvrir le créateur"
                  : item.create === "activity"
                    ? "Préparer l’activité"
                    : item.create === "lesson"
                      ? "Ouvrir le créateur"
                      : item.create === "list"
                        ? "Créer la liste"
                        : "Générer et enregistrer"}
            </ControlButton>
          )}
          {(item.create === "grammar" || item.create === "series") &&
            provider === "manual" && (
              <p className={ty.meta}>
                Choisissez une connexion IA dans les paramètres pour générer ce
                contenu.
              </p>
            )}
          {busy && (
            <p className={ty.meta} role="status">
              La génération peut prendre un moment. Le résultat sera conservé
              dans votre bibliothèque.
            </p>
          )}
          {error && (
            <p className={`${ty.body} ${s.error}`} role="alert">
              {error}
            </p>
          )}
        </form>
      )}
    </section>
  );
}
