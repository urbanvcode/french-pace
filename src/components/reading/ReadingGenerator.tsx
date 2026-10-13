"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ErrorMessage, ManualExchange, post } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import TopicPicker from "@/components/TopicPicker";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";
import ReadingExamOptions, {
  defaultReadingOptions,
} from "./ReadingExamOptions";
import { useReadingExamGeneration } from "./use-reading-exam-generation";
import { examConfigSchema } from "@/lib/reading-exam";
import ChoiceCards from "@/components/ui/ChoiceCards";

export default function ReadingGenerator({
  initiallyOpen = false,
}: {
  initiallyOpen?: boolean;
}) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [level, setLevel] = useState(
    () => getLearningPreferences().defaultLevel,
  );
  const [theme, setTheme] = useState("");
  const [exam, setExam] = useState("tcf");
  const [length, setLength] = useState("standard");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [readingOptions, setReadingOptions] = useState(defaultReadingOptions);
  const [useTheme, setUseTheme] = useState(false);
  const isExam = readingOptions.format === "exam";
  const isFullExam = isExam && readingOptions.scope === "full";
  const examGeneration = useReadingExamGeneration();
  async function run() {
    setBusy(true);
    setError("");
    try {
      const result =
        readingOptions.format === "exam"
          ? await examGeneration.run(
              examConfigSchema.parse({
                exam,
                level,
                theme: isFullExam || !useTheme ? "" : theme,
                scope: readingOptions.scope,
                focus: readingOptions.focus,
              }),
              provider,
              response || undefined,
            )
          : await post("/api/reading/generate", {
              level,
              theme: useTheme ? theme : "",
              exam,
              length,
              provider,
              response: response || undefined,
            });
      if (result.prompt) {
        setPrompt(result.prompt);
        setResponse("");
      } else {
        router.push(`/study/${result.id}?mode=reading`);
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "La génération a échoué.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <details className="panel generator-details" open={initiallyOpen}>
      <summary>
        <b>Générer une compréhension écrite TCF/TEF</b>
      </summary>
      <div className="stack" style={{ marginTop: 20 }}>
        <div className="generator-fields">
          {!isFullExam && (
            <ChoiceCards
              compact
              label={isExam ? "Niveau d’entraînement" : "Niveau"}
              value={level}
              onChange={setLevel}
              disabled={busy}
              options={["A1", "A2", "B1", "B2", "C1", "C2"].map((value) => ({
                value,
                label: value,
              }))}
            />
          )}
          <ChoiceCards
            label="Parcours"
            disabled={busy}
            value={exam}
            options={[
              {
                value: "tcf",
                label: "TCF Canada",
                detail: "Consignes et questions du parcours TCF",
              },
              {
                value: "tef",
                label: "TEF Canada",
                detail: "Consignes et questions du parcours TEF",
              },
              {
                value: "general",
                label: "Français général",
                detail: "Lecture libre et progression à votre rythme",
              },
            ]}
            onChange={(value) => {
              setExam(value);
              setReadingOptions((v) => ({
                ...v,
                format: value === "general" ? "passage" : v.format,
                focus: "everyday",
              }));
              setPrompt("");
              setResponse("");
            }}
          />
          {readingOptions.format === "passage" && (
            <ChoiceCards
              compact
              label="Longueur"
              value={length}
              onChange={setLength}
              disabled={busy}
              options={[
                { value: "standard", label: "500–700 mots" },
                { value: "long", label: "750–950 mots" },
                { value: "intense", label: "950–1200 mots" },
              ]}
            />
          )}
        </div>
        <ReadingExamOptions
          value={readingOptions}
          onChange={(value) => {
            setReadingOptions(value);
            setPrompt("");
            setResponse("");
          }}
          exam={exam}
          disabled={busy}
        />
        {!isFullExam && (
          <label className="generation-toggle">
            <input
              type="checkbox"
              checked={useTheme}
              onChange={(event) => setUseTheme(event.target.checked)}
            />
            <span>
              <span>
                <b>Choisir un thème · facultatif</b>
                <small>
                  Sans sélection, l’IA invente un sujet original hors des thèmes
                  prédéfinis.
                </small>
              </span>
            </span>
          </label>
        )}
        {isFullExam && (
          <p className="notice">
            Difficulté progressive et thèmes variés, comme à l’examen.
          </p>
        )}
        {!isFullExam && useTheme && (
          <TopicPicker
            optional={false}
            onRandom={() => setUseTheme(false)}
            value={theme}
            onChange={setTheme}
            topics={[
              "vie quotidienne",
              "travail au Canada",
              "logement",
              "environnement",
              "technologie et société",
              "santé publique",
              "culture et médias",
              "mobilité urbaine",
            ]}
          />
        )}
        {prompt && (
          <ManualExchange
            prompt={prompt}
            response={response}
            setResponse={setResponse}
          />
        )}
        <ErrorMessage message={error} />
        {readingOptions.format === "exam" && !busy && (
          <button
            className="revision-text-button"
            type="button"
            onClick={() => {
              examGeneration.reset();
              setPrompt("");
              setResponse("");
              setError("");
            }}
          >
            Préparer une nouvelle série
          </button>
        )}
        {readingOptions.format === "exam" && examGeneration.progress && (
          <p className="small" role="status">
            Questions vérifiées : {examGeneration.progress.questionsCompleted}/
            {examGeneration.progress.questionsTotal} · unités de lecture :{" "}
            {examGeneration.progress.completed}/{examGeneration.progress.total}.
            La génération reprend au prochain lot en cas d’interruption.
          </p>
        )}
        <button
          className="button primary"
          disabled={
            !ready ||
            busy ||
            (!isFullExam && useTheme && theme.trim().length < 2) ||
            (!!prompt && !response.trim())
          }
          onClick={run}
        >
          {busy
            ? "Création et vérification…"
            : response
              ? "Valider ce lot et continuer"
              : provider === "manual"
                ? "Préparer la demande IA"
                : readingOptions.format === "exam"
                  ? "Générer la série d’examen"
                  : "Générer le texte et le quiz"}
        </button>
      </div>
    </details>
  );
}
