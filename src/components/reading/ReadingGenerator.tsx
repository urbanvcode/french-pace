"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ErrorMessage, ManualExchange, post } from "../ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import TopicPicker from "@/components/TopicPicker";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";

export default function ReadingGenerator({ initiallyOpen = false }: { initiallyOpen?: boolean }) {
  const router = useRouter();
  const { provider, ready } = useAIProvider();
  const [level, setLevel] = useState(() => getLearningPreferences().defaultLevel);
  const [theme, setTheme] = useState("société, travail et vie quotidienne au Canada");
  const [exam, setExam] = useState("tcf");
  const [length, setLength] = useState("standard");
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run() {
    setBusy(true); setError("");
    try {
      const result = await post("/api/reading/generate", { level, theme, exam, length, provider, response: response || undefined });
      if (result.prompt) setPrompt(result.prompt);
      else { router.push(`/study/${result.id}?mode=reading`); router.refresh(); }
    } catch (e) { setError(e instanceof Error ? e.message : "La génération a échoué."); }
    finally { setBusy(false); }
  }
  return <details className="panel generator-details" open={initiallyOpen}>
    <summary><b>Générer une compréhension écrite TCF/TEF</b></summary>
    <div className="stack" style={{ marginTop: 20 }}>
      <div className="generator-fields">
        <label className="field">Niveau<select value={level} onChange={(e) => setLevel(e.target.value)}>{['A1','A2','B1','B2','C1','C2'].map((l) => <option key={l}>{l}</option>)}</select></label>
        <label className="field">Style<select value={exam} onChange={(e) => setExam(e.target.value)}><option value="tcf">TCF Canada</option><option value="tef">TEF Canada</option><option value="general">Français général</option></select></label>
        <label className="field">Longueur<select value={length} onChange={(e) => setLength(e.target.value)}><option value="standard">500–700 mots</option><option value="long">750–950 mots</option><option value="intense">950–1200 mots</option></select></label>
      </div>
      <TopicPicker value={theme} onChange={setTheme} topics={["vie quotidienne","travail au Canada","logement","environnement","technologie et société","santé publique","culture et médias","mobilité urbaine"]}/>
      {prompt && <ManualExchange prompt={prompt} response={response} setResponse={setResponse} />}
      <ErrorMessage message={error} />
      <button className="button primary" disabled={!ready || busy || theme.trim().length < 2} onClick={run}>{busy ? "Création du texte et du quiz…" : response ? "Valider et enregistrer" : provider === "manual" ? "Préparer la demande IA" : "Générer le texte et le quiz"}</button>
    </div>
  </details>;
}
