"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { useState } from "react";
import type { VocabularyItem } from "@prisma/client-frenchprep-v4";
import { ErrorMessage, ManualExchange, post } from "./ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { sessionAIKey, withSessionAI } from "@/lib/session-ai-cache";

export default function ExplainableText({ text, className = "" }: { text: string; className?: string }) {
  const { provider, ready } = useAIProvider();
  const [selected, setSelected] = useState("");
  const [word, setWord] = useState<VocabularyItem | null>(null);
  const [prompt, setPrompt] = useState("");
  const [response, setResponse] = useState("");
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState("");
  async function explain(french: string) {
    if (!ready || busy) return;
    setSelected(french); setWord(null); setPrompt(""); setResponse(""); setSaved(false); setBusy(true); setError("");
    try {
      const load = () => post<{ prompt?: string; word: VocabularyItem }>("/api/explain", { french, context: text, provider });
      const result = provider === "manual"
        ? await load()
        : await withSessionAI(sessionAIKey("word-explanation", provider, french, text), load);
      if (result.prompt) setPrompt(result.prompt); else setWord(result.word);
    } catch (e) { setError(e instanceof Error ? e.message : "L’explication a échoué."); }
    finally { setBusy(false); }
  }
  async function validateManual() {
    setBusy(true); setError("");
    try { const result = await post("/api/explain", { french: selected, context: text, provider, response }); setWord(result.word); setPrompt(""); }
    catch (e) { setError(e instanceof Error ? e.message : "L’explication a échoué."); }
    finally { setBusy(false); }
  }
  function selection(event: React.MouseEvent) {
    const value = window.getSelection()?.toString().replace(/\s+/g, " ").trim() || "";
    if (value && value.length <= 200 && text.includes(value)) { event.preventDefault(); void explain(value); }
  }
  return formatQuotedNodes(<div className={`explainable-block ${className}`} onContextMenu={selection}>
    <p lang="fr">{text.split(/([\p{L}]+(?:[’'-][\p{L}]+)*)/gu).map((part, index) => index % 2 ? <button type="button" className="lexical plain-word" key={index} onClick={() => void explain(part)}>{part}</button> : part)}</p>
    {(busy || selected) && <div className="lexical-explanation">
      {busy && <span className="small muted">Explication de « {selected} »…</span>}
      {word && <><div className="row between"><h3>{word.french}</h3><span className="badge">{word.cefrLevel}</span></div><p>{word.definitionFrench}</p><p className="small muted">{word.grammarFrench}</p><details><summary>Afficher l’anglais</summary><p lang="en">{word.english}</p></details><button className="button small" disabled={saved} onClick={async () => { await post('/api/flashcards', { action: 'save', id: word.id }); setSaved(true); }}>{saved ? "Ajouté au vocabulaire" : "Ajouter au vocabulaire"}</button></>}
      {prompt && <><ManualExchange prompt={prompt} response={response} setResponse={setResponse} /><button className="button small primary" disabled={!response || busy} onClick={validateManual}>Valider l’explication</button></>}
      <ErrorMessage message={error} />
    </div>}
  </div>);
}
