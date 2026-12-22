// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRef, type ReactNode, type Ref } from "react";
import AccentKeyboard from "@/components/AccentKeyboard";
import { ControlGroup } from "@/components/ui/ControlButton";
import RingMeter from "@/components/ui/RingMeter";
import t from "@/components/ui/Type.module.css";
import { ConnectorIcon, SaveIcon, iconSize } from "@/components/ui/icons";
import { wordCount } from "@/lib/schemas";
import type { WritingActivityContext } from "@/lib/writing/activity-context";
import s from "./WritingPaper.module.css";

const connectorPattern =
  /\b(?:cependant|toutefois|néanmoins|donc|puisque|ainsi|pourtant|car|mais|en revanche|par conséquent|de plus|en effet)\b/giu;

/** The connectors a text already uses, each once. */
export const connectorsIn = (text: string) => [...new Set(text.match(connectorPattern) || [])];

/**
 * The writing page (12.5, shared by the exam in 13.8): the text, the accent keys docked at its foot,
 * the connectors found so far, and one bar with the length ring, the saved state and the caller's
 * tools. It holds no draft: the caller keeps and saves the text.
 */
export default function WritingPaper({
  text,
  onText,
  disabled = false,
  placeholder = "Prenez un instant pour organiser vos idées, puis commencez à écrire…",
  label = "Votre réponse",
  minWords,
  maxWords,
  suggestedWords,
  status,
  tools,
  connectors = true,
  spellCheck,
  suggestionsKey,
  suggestionContext,
  editorRef,
  maxLength = 20000,
  compact = false,
  under,
}: {
  text: string;
  onText: (value: string) => void;
  disabled?: boolean;
  placeholder?: string;
  label?: string;
  minWords?: number | null;
  maxWords?: number | null;
  suggestedWords?: number | null;
  /** The saved state, such as « Enregistré ». */
  status?: ReactNode;
  /** More round tools beside the saved state, such as earlier drafts. */
  tools?: ReactNode;
  /** Shows the connectors found so far. Off where nothing should guide the writer. */
  connectors?: boolean;
  spellCheck?: boolean;
  /** Writing suggestions on the accent keys (AI). Leave out to offer none, as in an exam. */
  suggestionsKey?: string;
  suggestionContext?: WritingActivityContext;
  editorRef?: Ref<HTMLTextAreaElement>;
  maxLength?: number;
  /** A few sentences, not an essay: a short page, flush with its card. */
  compact?: boolean;
  /** A text drawn exactly under what is typed, such as a model to copy. The page grows with it. */
  under?: ReactNode;
}) {
  const scope = useRef<HTMLDivElement>(null);
  const words = wordCount(text);
  const outOfRange = Boolean((minWords && words < minWords) || (maxWords && words > maxWords));
  const target = minWords ? `${minWords}${maxWords ? `–${maxWords}` : "+"} mots` : `Environ ${suggestedWords ?? 0} mots`;
  const goal = maxWords || minWords || suggestedWords || 0;
  const found = connectors ? connectorsIn(text) : [];
  return (
    <div className={`${s.wrap} ${compact ? s.compact : ""}`} ref={scope}>
      <div className={s.paper}>
        <label className={`${s.editorLabel} ${under ? s.layered : ""}`}>
          <span className={s.srOnly}>{label}</span>
          {under && <div className={`${s.editor} ${s.under}`} lang="fr" aria-hidden="true">{under}</div>}
          <textarea
            ref={editorRef}
            aria-label={label}
            className={s.editor}
            lang="fr"
            value={text}
            disabled={disabled}
            maxLength={maxLength}
            spellCheck={spellCheck}
            onChange={(event) => onText(event.target.value)}
            placeholder={placeholder}
          />
        </label>
        <div className={s.accents}>
          <AccentKeyboard
            scope={scope}
            suggestionsKey={suggestionsKey}
            suggestionContext={suggestionContext}
            look="workshop"
            disabled={disabled}
            onInsert={(value) => onText(value)}
          />
        </div>
      </div>
      {connectors && (
        <div className={s.connectorLine} aria-live="polite">
          <span className={`${t.meta} ${s.connectorLabel}`}>
            <ConnectorIcon size={iconSize.sm} aria-hidden="true" />
            Connecteurs repérés
          </span>
          {found.length ? (
            <ul className={s.connectors}>
              {found.map((item) => (
                <li key={item.toLowerCase()} className={`${t.meta} motion-mark`}>
                  {item}
                </li>
              ))}
            </ul>
          ) : (
            <span className={t.meta}>aucun pour l’instant · reliez vos idées avec des connecteurs naturels</span>
          )}
        </div>
      )}
      <div className={s.bar}>
        <div className={s.length} data-out={outOfRange || undefined}>
          <RingMeter share={goal ? words / goal : 0} tone="writing">
            <span className={s.lengthWords}>{words}</span>
          </RingMeter>
          <span className={s.lengthText}>
            <span className={t.body}>
              <strong>{words}</strong> mots
            </span>
            <span className={t.meta}>{outOfRange && words > 0 && maxWords && words > maxWords ? `au-delà de ${target}` : `${target} attendus`}</span>
          </span>
          <progress className={s.srOnly} aria-label="Longueur du texte" value={Math.min(words, Math.max(words, goal))} max={Math.max(words, goal)} />
        </div>
        {(status || tools) && (
          <ControlGroup aria-label="Outils du brouillon" className={s.barTools}>
            {status && (
              <span className={`${t.meta} ${s.saved}`}>
                <SaveIcon size={iconSize.sm} aria-hidden="true" />
                <span className={s.savedText}>{status}</span>
              </span>
            )}
            {tools}
          </ControlGroup>
        )}
      </div>
    </div>
  );
}
