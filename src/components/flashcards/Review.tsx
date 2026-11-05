"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import { useEffect, useState } from "react";
import {
  CheckCircle2,
  Eye,
  Keyboard,
} from "lucide-react";
import { RestartIcon } from "@/components/ui/icons";
import { post, ErrorMessage } from "../ui";
export type ReviewCard = {
  id: string;
  french: string;
  english: string;
  contextSentence: string | null;
  partOfSpeech: string | null;
  cefrLevel: string;
  notes: string | null;
  intervals: Record<string, string>;
};
export default function Review({ cards }: { cards: ReviewCard[] }) {
  const [index, setIndex] = useState(0),
    [flipped, setFlipped] = useState(false),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const card = cards[index];
  useEffect(() => {
    function keys(event: KeyboardEvent) {
      if (!card || busy) return;
      if ((event.code === "Space" || event.code === "Enter") && !flipped) { event.preventDefault(); setFlipped(true); }
      if (flipped && ["1","2","3","4"].includes(event.key)) void grade(["again","hard","good","easy"][Number(event.key)-1]);
    }
    window.addEventListener("keydown",keys);
    return ()=>window.removeEventListener("keydown",keys);
  });
  async function grade(grade: string) {
    setBusy(true);
    try {
      await post("/api/flashcards", { action: "review", id: card.id, grade });
      setIndex(index + 1);
      setFlipped(false);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Review failed.");
    } finally {
      setBusy(false);
    }
  }
  if (!card)
    return formatQuotedNodes((
      <div className="empty review-complete">
        <CheckCircle2 size={35}/><span className="eyebrow">SESSION TERMINÉE</span>
        <h2>
          {cards.length
            ? "Révision terminée. Beau travail."
            : "Tout est à jour."}
        </h2>
        <p>
          {cards.length
            ? `${cards.length} expressions revues. Les cartes marquées « À revoir » reviendront dans dix minutes.`
            : "Enregistrez des expressions dans vos leçons ou revenez lors de la prochaine révision."}
        </p>
        <a className="button" href="/lessons">
          Explorer les leçons
        </a>
      </div>
    ));
  return formatQuotedNodes((
    <>
      <div className="review-session-head">
        <span>Rappelez-vous d’abord. Vérifiez ensuite.</span>
        <span>
          {index + 1} / {cards.length}
        </span>
      </div>
      <div className={`panel review-card ${flipped ? "flipped" : ""}`}>
        <span className="badge">
          {card.cefrLevel} · {card.partOfSpeech}
        </span>
        <h2 lang="fr">{card.french}</h2>
        {flipped ? (
          <>
            <p>{card.english}</p>
            <p className="serif muted" lang="fr">
              {card.contextSentence}
            </p>
            <p className="small muted">{card.notes}</p>
          </>
        ) : (
          <>
            <p className="muted">
              Pouvez-vous l’expliquer et l’utiliser dans une phrase ?
            </p>
            <button
              className="button primary"
              style={{ marginTop: 25 }}
              onClick={() => setFlipped(true)}
            >
              <Eye size={15}/> Afficher la réponse
            </button>
          </>
        )}
      </div>
      {flipped && (
        <div className="grades review-grades">
          {["again", "hard", "good", "easy"].map((g,index) => (
            <button
              key={g}
              disabled={busy}
              className="button"
              onClick={() => grade(g)}
            >
              <kbd>{index+1}</kbd><span>{({again:"À revoir",hard:"Difficile",good:"Bien",easy:"Facile"} as Record<string,string>)[g]}</span>
              <span className="small muted">{card.intervals[g]}</span>
            </button>
          ))}
        </div>
      )}
      <ErrorMessage message={error} />
      <p className="keyboard-hint"><Keyboard size={14}/> Espace pour retourner · 1–4 pour répondre</p>
    </>
  ));
}
