"use client";
import { useEffect, useState } from "react";
import { Languages, RotateCcw, Sparkles } from "lucide-react";
import InteractiveText from "./InteractiveText";
import { useAIProvider } from "@/lib/use-ai-provider";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { playFrenchAudio } from "@/lib/audioSettings";
import { getLearningPreferences } from "@/components/settings/LearningPreferences";

type Choice = { french: string; english: string };
type Exercise = { type: string; title: string; question: string; questionEnglish: string; choices: Choice[]; answer: string; answerEnglish: string; explanation: string; explanationEnglish: string; targetWord: string; hint: string; audioText: string };
type Correction = { verdict: "correct" | "partial" | "incorrect"; corrected: string; correctedEnglish: string; explanation: string; explanationEnglish: string; mistakes: { original: string; corrected: string; reason: string; reasonEnglish: string }[]; naturalAlternative: string; naturalAlternativeEnglish: string };
const modes = [
  ["blank", "Choisir le mot"], ["typed", "Compléter la phrase"], ["order", "Construire la phrase"],
  ["collocation", "Association naturelle"], ["dialogue", "Répondre au dialogue"],
  ["repair", "Corriger l'erreur"], ["sentence", "Écrire une phrase"], ["listen", "Écouter et compléter"],
  ["connector", "Choisir le connecteur"], ["paraphrase", "Reformuler le sens"],
  ["register", "Choisir le registre"], ["dialogue_choice", "Choisir la réponse naturelle"],
] as const;

export default function ExerciseStudio({ initialSource = "saved", setId, expressionCategory }: { initialSource?: "saved" | "expression" | "set"; setId?: string; expressionCategory?: string }) {
  const { provider, ready } = useAIProvider();
  const [type, setType] = useState<string>("blank");
  const [source, setSource] = useState<string>(initialSource);
  const [theme, setTheme] = useState("");
  const [level, setLevel] = useState(() => getLearningPreferences().defaultLevel);
  const [item, setItem] = useState<Exercise | null>(null);
  const [answer, setAnswer] = useState("");
  const [ordered, setOrdered] = useState<string[]>([]);
  const [result, setResult] = useState<Correction | null>(null);
  const [showTranslation, setShowTranslation] = useState(() => getLearningPreferences().translationHints);
  const [showFeedbackTranslation, setShowFeedbackTranslation] = useState(false);
  const [activeMistake, setActiveMistake] = useState<number | null>(null);
  const [previous, setPrevious] = useState<string[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [manualPrompt, setManualPrompt] = useState("");
  const [manualResponse, setManualResponse] = useState("");
  const [pending, setPending] = useState<"generate" | "correct">("generate");
  const [history, setHistory] = useState<{ targetWord: string; question: string; type?: string; verdict: Correction["verdict"] }[]>([]);
  const [library, setLibrary] = useState<Exercise[]>([]);
  const [historyReady, setHistoryReady] = useState(false);
  useEffect(() => { try { const stored = JSON.parse(localStorage.getItem("frenchprep-exercise-history") || "[]"); if (Array.isArray(stored)) setHistory(stored.slice(-100)); const cached = JSON.parse(localStorage.getItem("frenchprep-exercise-library") || "[]"); if (Array.isArray(cached)) setLibrary(cached.slice(-30)); } catch {} setHistoryReady(true); }, []);
  useEffect(() => { if (historyReady) localStorage.setItem("frenchprep-exercise-history", JSON.stringify(history.slice(-100))); }, [history, historyReady]);
  useEffect(() => { if (historyReady) localStorage.setItem("frenchprep-exercise-library", JSON.stringify(library.slice(-30))); }, [library, historyReady]);
  async function run(action: "generate" | "correct", response?: string, similar = false) {
    setBusy(true); setError(""); setPending(action);
    try {
      const data = action === "generate"
        ? { action, provider, type, source, reference: setId, expressionCategory, theme, level, previous, targetWord: similar ? item?.targetWord : undefined, response }
        : { action, provider, exercise: item, answer: item?.type === "order" ? ordered.join(" ") : answer, response };
      const output = await post("/api/vocabulary/exercise", data);
      if (output.prompt) { setManualPrompt(output.prompt); return; }
      setManualPrompt(""); setManualResponse("");
      if (action === "generate") {
        setItem(output.exercise); setAnswer(""); setOrdered([]); setResult(null);
        setShowTranslation(false); setShowFeedbackTranslation(false); setActiveMistake(null);
        setPrevious(v => [...v.slice(-9), output.exercise.question]);
        setLibrary(old => [...old.filter(i => i.question !== output.exercise.question), output.exercise].slice(-30));
      } else { setResult(output.correction); if (item) setHistory(old => [...old, { targetWord: item.targetWord, question: item.question, type: item.type, verdict: output.correction.verdict }].slice(-100)); }
    } catch (e) { setError(e instanceof Error ? e.message : "L'exercice a échoué."); }
    finally { setBusy(false); }
  }
  const chosen = item?.choices.find(c => c.french === answer);
  function highlightedAnswer(value: string, feedback: Correction) {
    const matches = feedback.mistakes.map((m, index) => ({ index, at: value.toLocaleLowerCase("fr").indexOf(m.original.toLocaleLowerCase("fr")), length: m.original.length })).filter(m => m.at >= 0).sort((a, b) => a.at - b.at);
    const parts: React.ReactNode[] = [];
    let cursor = 0;
    for (const match of matches) {
      if (match.at < cursor) continue;
      if (match.at > cursor) parts.push(<InteractiveText key={`text-${cursor}`} text={value.slice(cursor, match.at)} />);
      parts.push(<span key={`mistake-${match.index}`} className={`exercise-inline-mistake ${activeMistake === match.index ? "active" : ""}`} role="button" tabIndex={0} onClick={() => setActiveMistake(match.index)} onKeyDown={e => { if (e.key === "Enter") setActiveMistake(match.index); }} title={feedback.mistakes[match.index].reason}><InteractiveText text={value.slice(match.at, match.at + match.length)} /></span>);
      cursor = match.at + match.length;
    }
    if (cursor < value.length) parts.push(<InteractiveText key="tail" text={value.slice(cursor)} />);
    return parts;
  }
  return <div className="exercise-studio stack">
    <div className="exercise-summary"><span><b>{history.length}</b> réponses analysées</span><span><b>{history.filter(h => ["blank", "collocation", "order", "connector", "paraphrase", "register", "dialogue_choice"].includes(h.type || "") && h.verdict === "correct").length}</b> reconnaissances réussies</span><span><b>{history.filter(h => ["typed", "dialogue", "repair", "sentence", "listen"].includes(h.type || "") && h.verdict === "correct").length}</b> productions réussies</span><span><b>{history.filter(h => h.verdict !== "correct").length}</b> à retravailler</span></div>
    <div className="exercise-toolbar">
      <label>Exercice<select value={type} onChange={e => setType(e.target.value)}>{modes.map(([id, label]) => <option value={id} key={id}>{label}</option>)}</select></label>
      <label>Source<select value={source} onChange={e => setSource(e.target.value)}><option value="saved">Mes mots</option><option value="due">À réviser</option>{setId && <option value="set">Cette série</option>}<option value="theme">Un thème</option><option value="expression">Expressions</option></select></label>
      <label>Niveau<select value={level} onChange={e => setLevel(e.target.value)}>{["A1", "A2", "B1", "B2", "C1", "C2"].map(l => <option key={l}>{l}</option>)}</select></label>
      {source === "theme" && <label>Thème<input value={theme} onChange={e => setTheme(e.target.value)} placeholder="Ex. logement, travail" /></label>}
      <button className="button primary" disabled={busy || !ready} onClick={() => void run("generate")}><Sparkles size={16} />{item ? "Nouvel exercice IA" : "Créer un exercice IA"}</button>
    </div>
    {!!library.length && <button className="button small ghost" onClick={() => { setItem(library[library.length - 1]); setAnswer(""); setOrdered([]); setResult(null); }}>Reprendre le dernier exercice sauvegardé</button>}
    {item && <section className="panel exercise-card">
      <span className="eyebrow">{item.title} · {item.targetWord}</span>
      <div className="exercise-question"><InteractiveText text={item.question} /></div>
      {item.type === "listen" && <button className="button" onClick={() => void playFrenchAudio(item.audioText)}>🔊 Écouter la phrase</button>}
      <button className="button ghost small" onClick={() => setShowTranslation(v => !v)}><Languages size={15} /> {showTranslation ? "Masquer" : "Traduire"}</button>
      {showTranslation && <p className="exercise-translation">{item.questionEnglish}</p>}
      {item.hint && <p className="small muted">Indice : {item.hint}</p>}
      {["blank", "collocation", "connector", "paraphrase", "register", "dialogue_choice"].includes(item.type) ? <div className="exercise-options">{item.choices.map(c => <div className="exercise-option" key={c.french}><InteractiveText text={c.french} /><button className={`button small ${answer === c.french ? "primary" : "ghost"}`} disabled={!!result} onClick={() => setAnswer(c.french)}>{answer === c.french ? "Choisi" : "Choisir"}</button>{showTranslation && <small>{c.english}</small>}</div>)}</div>
        : item.type === "order" ? <><div className="exercise-options">{item.choices.map((c, i) => <button key={i} className="button ghost" disabled={ordered.includes(c.french) || !!result} onClick={() => setOrdered(v => [...v, c.french])}>{c.french}</button>)}</div><div className="exercise-order">{ordered.join(" ") || "Sélectionnez les mots dans l'ordre."} <button className="button small ghost" onClick={() => setOrdered([])}><RotateCcw size={14} /></button></div></>
        : <textarea className="exercise-answer" value={answer} disabled={!!result} onChange={e => setAnswer(e.target.value)} placeholder="Écrivez votre réponse en français…" />}
      {chosen && showTranslation && <small className="muted">{chosen.english}</small>}
      {!result && <button className="button primary" disabled={busy || !(item.type === "order" ? ordered.length : answer.trim())} onClick={() => void run("correct")}>{busy ? "Analyse de votre réponse…" : "Corriger avec l'IA"}</button>}
      {result && <div className={`exercise-feedback ${result.verdict}`}>
        {item.type === "listen" && <p><b>Phrase entendue :</b> <InteractiveText text={item.audioText} /></p>}
        <strong>{result.verdict === "correct" ? "✓ Correct" : result.verdict === "partial" ? "◐ Presque correct" : "✕ À corriger"}</strong>
        <p><b>Votre réponse :</b> {highlightedAnswer(item.type === "order" ? ordered.join(" ") : answer, result)}</p>
        {result.mistakes.map((m, i) => <div className={`exercise-mistake ${activeMistake === i ? "active" : ""}`} key={i} onClick={() => setActiveMistake(i)}><span><del>{m.original}</del> → <b>{m.corrected}</b></span><p><InteractiveText text={m.reason} /></p>{showFeedbackTranslation && <small>{m.reasonEnglish}</small>}</div>)}
        <p><b>Correction :</b> <InteractiveText text={result.corrected} /></p>
        <p><b>Pourquoi :</b> <InteractiveText text={result.explanation} /></p>
        {result.naturalAlternative && <p><b>Autre formulation naturelle :</b> <InteractiveText text={result.naturalAlternative} /></p>}
        <button className="button small ghost" onClick={() => setShowFeedbackTranslation(v => !v)}><Languages size={15} /> {showFeedbackTranslation ? "Masquer les traductions" : "Traduire la correction"}</button>
        {showFeedbackTranslation && <div className="exercise-translation"><p>{result.correctedEnglish}</p><p>{result.explanationEnglish}</p>{result.naturalAlternativeEnglish && <p>{result.naturalAlternativeEnglish}</p>}</div>}
        <div className="row gap-xs"><button className="button small" onClick={() => { setResult(null); setAnswer(""); setOrdered([]); }}>Réessayer</button><button className="button small primary" onClick={() => void run("generate", undefined, true)}>Exercice similaire sur « {item.targetWord} » →</button></div>
      </div>}
    </section>}
    {manualPrompt && <><ManualExchange prompt={manualPrompt} response={manualResponse} setResponse={setManualResponse} /><button className="button primary" disabled={busy || !manualResponse.trim()} onClick={() => void run(pending, manualResponse)}>Valider la réponse IA</button></>}
    <ErrorMessage message={error} />
  </div>;
}
