// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SoundBars from "@/components/ui/SoundBars";
import { AiIcon, ListenIcon, LoadingIcon, RefreshIcon, TranslateIcon, iconSize } from "@/components/ui/icons";
import { useAIProvider } from "@/lib/use-ai-provider";
import { ErrorMessage, post } from "../ui";
import InteractiveText from "./InteractiveText";
import type { WordCardNextContext } from "./WordCardNext";
import s from "./WordCardNext.module.css";

type Extra = { french: string; english: string; noteFrench: string };

const translateTint = { "--control-tint": "var(--word-action-translate)" } as CSSProperties;

/**
 * Exemples: the card's own sentences, then « Nouvelles phrases », where the AI writes five more
 * with what to remember from each (the current card's « Cinq nouvelles phrases », same route).
 */
export default function WordCardNextExamples({ context, unsaved }: { context: WordCardNextContext; unsaved: boolean }) {
  const { word, details, forms, playing, listen, open } = context;
  const { provider, ready } = useAIProvider();
  const [shown, setShown] = useState<Set<string>>(new Set());
  const [extra, setExtra] = useState<Extra[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function generate() {
    setBusy(true);
    setError("");
    try {
      const result = await post("/api/vocabulary/sentences", { id: word.id, provider });
      if (result.sentences) setExtra(result.sentences);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La génération a échoué.");
    } finally {
      setBusy(false);
    }
  }
  const row = (key: string, french: string, english: string, note?: string) => (
    <li key={key} className={s.example}>
      <p className={s.sentence} lang="fr">
        <InteractiveText text={french} targetWord={word.french} targetWordForms={forms} onWordClick={(clicked) => open(clicked)} />
      </p>
      <span className={s.tools}>
        <ControlButton variant="icon" size="inline" tooltip="Écouter la phrase" onClick={() => listen(french)}>
          {playing === french ? <SoundBars /> : <ListenIcon size={iconSize.sm} />}
        </ControlButton>
        {english && (
          <ControlButton
            variant="icon"
            size="inline"
            tooltip="Voir la traduction"
            aria-pressed={shown.has(key)}
            style={translateTint}
            onClick={() =>
              setShown((was) => {
                const next = new Set(was);
                if (!next.delete(key)) next.add(key);
                return next;
              })
            }
          >
            <TranslateIcon size={iconSize.sm} />
          </ControlButton>
        )}
      </span>
      {shown.has(key) && (
        <p className={`${s.english} motion-fade-in`} lang="en">
          {english}
        </p>
      )}
      {note && <p className={s.english}>{note}</p>}
    </li>
  );
  return (
    <div className={s.stack}>
      <ol className={s.examples}>
        {(details?.examples || []).map((example, index) => row(`own-${index}`, example.french, example.english))}
        {!details?.examples?.length && <li className={s.empty}>Cette fiche n’a pas encore d’exemples.</li>}
      </ol>
      {!unsaved && (
        <section className={s.more} aria-label="Nouvelles phrases">
          <div className={s.moreHead}>
            <div>
              <h3 className={s.moreTitle}>Nouvelles phrases</h3>
              <p className={s.body}>L’IA écrit cinq phrases avec ce mot, et ce qu’il faut retenir de chacune.</p>
            </div>
            <ControlButton
              variant="primary"
              size="comfortable"
              disabled={!ready || busy}
              icon={busy ? <LoadingIcon size={iconSize.md} className="spin" /> : extra.length ? <RefreshIcon size={iconSize.md} /> : <AiIcon size={iconSize.md} />}
              onClick={() => void generate()}
            >
              {busy ? "Création…" : extra.length ? "Cinq autres phrases" : "Générer cinq phrases"}
            </ControlButton>
          </div>
          <div role="status" className={s.body}>
            {busy ? "L’IA prépare cinq nouveaux exemples…" : ""}
          </div>
          {extra.length > 0 && (
            <ol className={`${s.examples} motion-fade-in`} aria-busy={busy}>
              {extra.map((item, index) => row(`extra-${index}-${item.french}`, item.french, item.english, item.noteFrench))}
            </ol>
          )}
          <ErrorMessage message={error} report="Word card: examples" />
        </section>
      )}
    </div>
  );
}
