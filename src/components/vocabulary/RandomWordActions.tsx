"use client";
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Dices, Shuffle, LoaderCircle } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import { ErrorMessage, ManualExchange, post } from "@/components/ui";
import { PlannerDialog } from "@/components/schedule/PlannerPrimitives";
import { useAIProvider } from "@/lib/use-ai-provider";
import { wordDetailsSchema, type WordDetails } from "@/lib/vocabulary";
import { serviceError } from "@/lib/service-error";
import WordCard, { type CollectionWord } from "./WordCard";
import VocabularyProgress from "./VocabularyProgress";

type Generation = {
  draftId?: string; candidate?: string; prompt?: string; ready?: boolean;
  preview?: WordDetails; currentWord?: string; completed?: number; total?: number;
  currentFamilies?: number; totalCurrentFamilies?: number;
};

function savedCard(word: any): CollectionWord {
  let details = null;
  try {
    const parsed = wordDetailsSchema.safeParse(JSON.parse(word.detailsJson || "null"));
    if (parsed.success) details = parsed.data;
  } catch {}
  return { ...word, details, learned: !!word.learnedAt || word.status === "mastered" };
}
function previewCard(details: WordDetails): CollectionWord {
  return {
    id: `family-preview:${details.french}`, french: details.french, english: details.english,
    cefrLevel: details.cefrLevel, partOfSpeech: details.partOfSpeech,
    definitionFrench: details.definitionFrench, grammarFrench: details.grammarFrench,
    contextSentence: details.examples[0]?.french || null, notes: null,
    learned: false, repetitions: 0, status: "new", favorite: false, details,
  };
}

export default function RandomWordActions() {
  const { provider, ready } = useAIProvider();
  const [word, setWord] = useState<CollectionWord | null>(null);
  const [generation, setGeneration] = useState<Generation>({});
  const [open, setOpen] = useState(false), [busy, setBusy] = useState(false);
  const [viewBusy, setViewBusy] = useState(false), [error, setError] = useState("");
  const [response, setResponse] = useState("");
  const [viewError, setViewError] = useState(false);
  const running = useRef(false);
  async function viewRandom() {
    setViewBusy(true); setError(""); setViewError(false);
    try {
      const result = await fetch("/api/vocabulary/random", { cache: "no-store" });
      const body = await result.json();
      if (!result.ok) throw new Error(serviceError(body.error, result.status));
      setWord(savedCard(body.word));
    } catch (e) { setError(e instanceof Error ? e.message : "Fiche indisponible."); setViewError(true); setOpen(true); }
    finally { setViewBusy(false); }
  }
  async function generateWord(previous: Generation = generation, pasted?: string) {
    setOpen(true); setBusy(true); setError(""); setViewError(false); running.current = true;
    try {
      let result = await post<Generation>("/api/vocabulary/random", {
        provider, draftId: previous.draftId, candidate: previous.candidate, response: pasted,
      });
      setGeneration(result); setResponse("");
      while (running.current && !result.ready && !result.prompt) {
        result = await post<Generation>("/api/vocabulary/random", { provider, draftId: result.draftId });
        setGeneration(result);
      }
      if (result.ready && result.preview && running.current) {
        setWord(previewCard(wordDetailsSchema.parse(result.preview)));
        setOpen(false); setGeneration({});
      }
    } catch (e) { setError(e instanceof Error ? e.message : "Génération interrompue."); }
    finally { setBusy(false); running.current = false; }
  }
  return <>
    <TooltipButton className="button word-action-icon-button" tooltip="Créer un nouveau mot au hasard" aria-label="Créer un nouveau mot au hasard" disabled={!ready || busy || viewBusy} onClick={() => {
      const pending = !!generation.draftId || !!generation.prompt;
      if (pending) { setViewError(false); setOpen(true); } else { setGeneration({}); setResponse(""); void generateWord({}); }
    }}>
      {busy ? <LoaderCircle size={17} className="spin" /> : <Dices size={17} />}
    </TooltipButton>
    <TooltipButton className="button word-action-icon-button" tooltip="Ouvrir une fiche au hasard" aria-label="Ouvrir une fiche au hasard" disabled={busy || viewBusy} onClick={() => void viewRandom()}>
      {viewBusy ? <LoaderCircle size={17} className="spin" /> : <Shuffle size={17} />}
    </TooltipButton>
    {open && <PlannerDialog title={viewError ? "Une fiche au hasard" : "Un mot à découvrir"} onClose={() => { running.current = false; setOpen(false); }}>
      {!viewError && <>
      <p className="muted">Un nouveau mot absent de votre dictionnaire, avec ses exemples, sa famille, ses synonymes et ses antonymes. Vous pourrez choisir de l’enregistrer.</p>
      <VocabularyProgress busy={busy} total={1} completed={generation.completed || 0} label={generation.currentWord || generation.candidate || "Création de la fiche…"} />
      {!!generation.totalCurrentFamilies && <p className="small muted">Famille : {generation.currentFamilies || 0} / {generation.totalCurrentFamilies} aperçus</p>}
      </>}
      <ErrorMessage message={error} />
      {!viewError && !!generation.prompt && !busy && <ManualExchange prompt={generation.prompt} response={response} setResponse={setResponse} />}
      {!viewError && !busy && <button className="button primary" disabled={!ready || (!!generation.prompt && !response.trim())} onClick={() => void generateWord(generation, generation.prompt ? response : undefined)}>
        {generation.prompt ? "Valider et continuer" : generation.draftId ? "Reprendre" : "Réessayer"}
      </button>}
    </PlannerDialog>}
    {word && createPortal(<WordCard key={word.id} word={word} modalOnly initialOpen onClose={() => setWord(null)} />, document.body)}
  </>;
}
