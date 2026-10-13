"use client";

import TopicPicker from "@/components/TopicPicker";
import VisualSelect from "@/components/ui/VisualSelect";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ErrorMessage, ManualExchange, post } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";
import VocabularyProgress from "./VocabularyProgress";

export default function VocabularyBuilder({ total }: { total: number }) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [level, setLevel] = useState(
    () => getLearningPreferences().defaultLevel,
  );
  const [theme, setTheme] = useState("");
  const [focus, setFocus] = useState("essential");
  const [count, setCount] = useState(5);
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(nextFocus = focus) {
    setFocus(nextFocus);
    setBusy(true);
    setError("");
    try {
      const requestCount = nextFocus === "verbs" ? Math.min(count, 2) : count;
      const result = await post("/api/vocabulary/pack", {
        level,
        focus: nextFocus,
        theme,
        count: requestCount,
        provider,
        response: response || undefined,
      });
      if (result.prompt) setPrompt(result.prompt);
      else {
        setPrompt("");
        setResponse("");
        router.push(`/vocabulary?pack=${result.id}`);
        router.refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "La génération a échoué.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="panel stack vocabulary-builder">
      {busy && <VocabularyProgress busy label="Préparation de vos mots…" />}
      <div className="row between">
        <div>
          <span className="eyebrow">PARCOURS PROGRESSIF</span>
          <h2>Développer le vocabulaire essentiel</h2>
        </div>
        <span className="badge">{total}/1000 mots enregistrés</span>
      </div>
      <div className="progress-track">
        <i style={{ width: `${Math.min(100, total / 10)}%` }} />
      </div>
      <div className="generator-fields">
        <label className="field">
          Niveau
          <VisualSelect
            value={level}
            onChange={(e) => setLevel(e.target.value)}
            aria-label="Niveau"
          >
            {["A1", "A2", "B1", "B2", "C1", "C2"].map((l) => (
              <option key={l}>{l}</option>
            ))}
          </VisualSelect>
        </label>
        <label className="field">
          Nombre
          <VisualSelect
            value={count}
            onChange={(e) => setCount(Number(e.target.value))}
            aria-label="Nombre"
          >
            <option value="5">5</option>
            <option value="10">10</option>
          </VisualSelect>
        </label>
      </div>
      <TopicPicker value={theme} onChange={setTheme} />
      <div className="row">
        <button
          className="button"
          disabled={!ready || busy}
          onClick={() => run("essential")}
        >
          + Mots essentiels
        </button>
        <button
          className="button"
          disabled={!ready || busy}
          onClick={() => run("verbs")}
        >
          + 2 verbes essentiels
        </button>
        <button
          className="button"
          disabled={!ready || busy}
          onClick={() => run("connectors")}
        >
          + Connecteurs
        </button>
        <button
          className="button"
          disabled={!ready || busy}
          onClick={() => run("theme")}
        >
          + Série thématique
        </button>
      </div>
      {prompt && (
        <>
          <ManualExchange
            prompt={prompt}
            response={response}
            setResponse={setResponse}
          />
          <button
            className="button primary"
            disabled={!response || busy}
            onClick={() => run(focus)}
          >
            Valider et enregistrer
          </button>
        </>
      )}
      {busy && (
        <p className="small muted">
          Création des fiches, exemples et conjugaisons…
        </p>
      )}
      <ErrorMessage message={error} />
    </section>
  );
}
