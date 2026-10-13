"use client";

import VisualSelect from "@/components/ui/VisualSelect";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ErrorMessage, ManualExchange, post } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import TopicPicker from "@/components/TopicPicker";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";

export default function WritingGenerator({
  lessons,
  initialLessonId,
}: {
  lessons: { id: string; title: string }[];
  initialLessonId?: string;
}) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [exam, setExam] = useState("tcf");
  const [task, setTask] = useState("task2");
  const [level, setLevel] = useState(
    () => getLearningPreferences().defaultLevel,
  );
  const [theme, setTheme] = useState("");
  const [lessonId, setLessonId] = useState(initialLessonId || "");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  function changeExam(value: string) {
    setExam(value);
    setTask(
      value === "tef" ? "sectionA" : value === "tcf" ? "task2" : "opinion",
    );
    setPrompt("");
    setResponse("");
  }

  async function run() {
    setBusy(true);
    setError("");
    try {
      const result = await post("/api/writing/generate", {
        exam,
        task,
        level,
        theme,
        lessonId: lessonId || undefined,
        provider,
        response: response || undefined,
      });
      if (result.prompt) setPrompt(result.prompt);
      else {
        setPrompt("");
        setResponse("");
        router.push(`/writing?prompt=${result.id}`);
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "La génération a échoué.");
    } finally {
      setBusy(false);
    }
  }

  const tasks =
    exam === "tcf"
      ? [
          ["task1", "Tâche 1"],
          ["task2", "Tâche 2"],
          ["task3", "Tâche 3"],
        ]
      : exam === "tef"
        ? [
            ["sectionA", "Section A"],
            ["sectionB", "Section B"],
          ]
        : [
            ["opinion", "Texte d’opinion"],
            ["email", "Courriel"],
            ["summary", "Synthèse"],
          ];

  return (
    <section className="panel writing-generator writing-setup">
      <div className="writing-setup-head">
        <div>
          <span className="eyebrow">NOUVEL EXERCICE</span>
          <h2>Construire votre séance</h2>
          <p className="muted">
            Choisissez un parcours, une tâche et un niveau. FrenchPrep crée
            ensuite une consigne originale.
          </p>
        </div>
        <span className="setup-number">3 étapes</span>
      </div>
      <div className="writing-step">
        <span>1</span>
        <div>
          <b>Parcours</b>
          <div className="choice-chips">
            {[
              ["tcf", "TCF Canada"],
              ["tef", "TEF Canada"],
              ["general", "Français général"],
            ].map(([value, label]) => (
              <button
                className={exam === value ? "active" : ""}
                onClick={() => changeExam(value)}
                key={value}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="writing-step">
        <span>2</span>
        <div>
          <b>Format</b>
          <div className="choice-chips">
            {tasks.map(([value, label]) => (
              <button
                className={task === value ? "active" : ""}
                onClick={() => setTask(value)}
                key={value}
              >
                {label}
              </button>
            ))}
          </div>
        </div>
      </div>
      <div className="writing-step">
        <span>3</span>
        <div>
          <label className="field writing-level">
            Niveau
            <VisualSelect
              value={level}
              onChange={(e) => setLevel(e.target.value)}
              aria-label="Niveau"
            >
              {["A1", "A2", "B1", "B2", "C1", "C2"].map((value) => (
                <option key={value}>{value}</option>
              ))}
            </VisualSelect>
          </label>
          <TopicPicker
            value={theme}
            onChange={setTheme}
            topics={[
              "vie quotidienne",
              "travail et études",
              "logement",
              "services publics",
              "environnement",
              "technologie",
              "vie de quartier",
              "culture et loisirs",
            ]}
          />
        </div>
      </div>
      <details className="linked-lesson">
        <summary>Utiliser une leçon comme source</summary>
        <label className="field">
          Leçon liée
          <VisualSelect
            value={lessonId}
            onChange={(e) => setLessonId(e.target.value)}
            aria-label="Leçon liée"
          >
            <option value="">Aucune</option>
            {lessons.map((lesson) => (
              <option value={lesson.id} key={lesson.id}>
                {lesson.title}
              </option>
            ))}
          </VisualSelect>
        </label>
      </details>
      {prompt && (
        <ManualExchange
          prompt={prompt}
          response={response}
          setResponse={setResponse}
        />
      )}
      <ErrorMessage message={error} />
      <button
        className="button primary writing-generate-button"
        disabled={busy || !ready || (Boolean(theme) && theme.trim().length < 2)}
        onClick={run}
      >
        {busy
          ? "Création…"
          : response
            ? "Valider et enregistrer"
            : provider === "manual"
              ? "Préparer la consigne IA"
              : "Générer l’exercice"}
      </button>
    </section>
  );
}
