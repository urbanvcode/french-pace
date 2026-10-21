"use client";
import { useEffect, useRef, useState } from "react";
import { LoaderCircle, History, PencilLine } from "lucide-react";
import AccentKeyboard from "@/components/AccentKeyboard";
import WritingEvaluation from "@/components/writing/WritingEvaluation";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { useAIProvider } from "@/lib/use-ai-provider";
import { analysisWordCount } from "@/lib/text-analysis";
import type { z } from "zod";
import type { freeWritingSchema } from "@/lib/writing/free-writing";
import s from "./TextAnalysisWorkspace.module.css";
type Result = z.infer<typeof freeWritingSchema>;
type Entry = { id: string; text: string; date: string; result: Result };
export default function FreeWriting() {
  const { provider, ready } = useAIProvider();
  const scope = useRef<HTMLElement>(null);
  const [text, setText] = useState(""),
    [loaded, setLoaded] = useState(false);
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const [prompt, setPrompt] = useState(""),
    [response, setResponse] = useState("");
  const [submitted, setSubmitted] = useState("");
  const [entry, setEntry] = useState<{ text: string; result: Result } | null>(
    null,
  );
  const [history, setHistory] = useState<Entry[]>([]),
    [showHistory, setShowHistory] = useState(false);
  async function refresh(restore = false) {
    const r = await fetch("/api/writing/free");
    if (!r.ok) throw new Error("Impossible de charger les écrits enregistrés.");
    const items: Entry[] = (await r.json()).items;
    setHistory(items);
    const id = new URLSearchParams(window.location.search).get("submission");
    const selected = items.find((item) => item.id === id);
    if (restore && selected)
      setEntry({ text: selected.text, result: selected.result });
  }
  useEffect(() => {
    try {
      setText(localStorage.getItem("frenchprep:free-writing") || "");
    } catch {
      /* storage unavailable */
    }
    setLoaded(true);
    void refresh(true).catch((e) => setError(e.message));
  }, []);
  useEffect(() => {
    if (loaded) {
      try {
        localStorage.setItem("frenchprep:free-writing", text);
      } catch {
        /* storage unavailable */
      }
    }
  }, [text, loaded]);
  async function evaluate(manual = false) {
    const source = manual ? submitted : text;
    setBusy(true);
    setError("");
    try {
      const data = await post<{ prompt?: string; result?: Result }>(
        "/api/writing/free",
        { userText: source, provider, ...(manual ? { response } : {}) },
      );
      if (data.prompt) {
        setPrompt(data.prompt);
        setSubmitted(source);
        setResponse("");
      }
      if (data.result) {
        setEntry({ text: source, result: data.result });
        setPrompt("");
        setResponse("");
        await refresh();
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : "Évaluation impossible.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className={s.freeWriting}>
      <div className={s.toolbar}>
        <span className="muted">
          Un espace pour essayer, corriger et progresser à votre rythme.
        </span>
        <button
          className="button small"
          aria-expanded={showHistory}
          onClick={() => setShowHistory(!showHistory)}
        >
          <History size={16} /> Mes écrits ({history.length})
        </button>
      </div>
      {showHistory && (
        <section
          className={s.writingHistory}
          aria-label="Historique des écrits libres"
        >
          {!history.length && <p>Aucun écrit évalué pour le moment.</p>}
          {history.map((item) => (
            <button
              key={item.id}
              onClick={() => {
                setEntry({ text: item.text, result: item.result });
                setShowHistory(false);
              }}
            >
              <span>{item.text.slice(0, 100)}</span>
              <small>
                {new Date(item.date).toLocaleDateString("fr-FR")} ·{" "}
                {item.result.estimatedCefr}
              </small>
            </button>
          ))}
        </section>
      )}
      <section ref={scope} className={`${s.composer} ${s.draftComposer}`}>
        <h2>Qu’avez-vous envie d’écrire ?</h2>
        <p className="muted">
          Une pensée, un récit, un message, quelques phrases… Aucun sujet ni
          niveau imposé. Votre bilan distingue les erreurs des suggestions et
          vous aide à améliorer votre propre texte.
        </p>
        <textarea
          aria-label="Votre texte libre en français"
          placeholder="Écrivez librement en français…"
          lang="fr"
          value={text}
          maxLength={20000}
          disabled={busy}
          onChange={(e) => {
            setText(e.target.value);
            setPrompt("");
          }}
        />
        <AccentKeyboard
          scope={scope}
          suggestionsKey="free-writing"
          disabled={busy}
          onInsert={(value) => {
            setText(value);
            setPrompt("");
          }}
        />
        <div className={s.composeFooter}>
          <span className={analysisWordCount(text) > 3000 ? s.invalid : ""}>
            {analysisWordCount(text)} / 3 000 mots
          </span>
          <button
            className="button primary"
            disabled={
              !loaded ||
              !ready ||
              busy ||
              text.trim().length < 3 ||
              analysisWordCount(text) > 3000
            }
            onClick={() => void evaluate()}
          >
            {busy ? (
              <LoaderCircle size={17} className="spin" />
            ) : (
              <PencilLine size={17} />
            )}{" "}
            {busy ? "Évaluation en cours…" : "Évaluer mon texte"}
          </button>
        </div>
        <small className="muted">
          Brouillon conservé sur cet appareil. Le niveau estimé dépend de la
          longueur et de la variété du texte ; il ne constitue pas un résultat
          officiel.
        </small>
        {prompt && (
          <>
            <ManualExchange
              prompt={prompt}
              response={response}
              setResponse={setResponse}
            />
            <button
              className="button primary"
              disabled={busy || !response.trim()}
              onClick={() => void evaluate(true)}
            >
              Valider le bilan
            </button>
          </>
        )}
      </section>
      <ErrorMessage message={error} />
      {entry && (
        <section className={s.freeResult} aria-label="Bilan de votre écrit">
          <p className={s.levelEvidence}>{entry.result.levelEvidence}</p>
          {text !== entry.text && (
            <p className="muted">
              Ce bilan porte sur la version évaluée. Évaluez votre brouillon
              pour obtenir un nouveau bilan.
            </p>
          )}
          <WritingEvaluation
            key={JSON.stringify(entry)}
            freeWriting
            result={entry.result}
            sourceText={entry.text}
            busy={busy}
            onUse={(value) => {
              setText(value);
              setPrompt("");
              scope.current?.scrollIntoView({ behavior: "smooth" });
            }}
          />
        </section>
      )}
    </div>
  );
}
