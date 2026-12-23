// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRef, type ReactNode, type Ref } from "react";
import AccentKeyboard from "@/components/AccentKeyboard";
import ControlButton from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import { ConnectorIcon, SaveIcon, iconSize } from "@/components/ui/icons";
import { wordCount } from "@/lib/schemas";
import type { WritingActivityContext } from "@/lib/writing/activity-context";
import s from "./WritingPaper.module.css";

const connectorPattern =
  /(?<!\p{L})(?:au début|d['’]abord|ensuite|puis|enfin|finalement|parce que|comme|alors|c['’]est pourquoi|cependant|toutefois|néanmoins|pourtant|donc|puisque|ainsi|car|mais|en revanche|par conséquent|de plus|par ailleurs|en effet|grâce à|même si|afin de|pour que|heureusement|malheureusement)(?!\p{L})/giu;

/** The connectors a text already uses, each once. */
export const connectorsIn = (text: string) => [...new Set((text.match(connectorPattern) || []).map((one) => one.toLocaleLowerCase("fr")))];

/** A line written by hand: its ink runs as the text grows, to the end at the asked length. */
const HAND = "M24 74C40 22 64 18 62 50S38 98 58 94 92 34 106 36 84 92 104 90 134 42 148 46 128 88 148 88 176 52 190 56 178 88 196 86 226 62 272 66";

/**
 * The writing page (redrawn 23 Dec 2026), shared by the workshop, the ateliers and the exam: the text
 * alone on the page, the accent keys under it, then one line with its length in ink, the connectors
 * found so far, the saved state, and the caller's tools and main action. It holds no draft: the caller keeps and saves the text.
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
  action,
  meter,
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
  /** The main action, at the end of the line. */
  action?: ReactNode;
  /** In place of the length: how far a copy is, for example. */
  meter?: ReactNode;
}) {
  const scope = useRef<HTMLDivElement>(null);
  const words = wordCount(text);
  const outOfRange = Boolean((minWords && words < minWords) || (maxWords && words > maxWords));
  const goal = maxWords || minWords || suggestedWords || 0;
  const start = minWords || suggestedWords || maxWords || 0;
  const said = !start ? "" : maxWords && words > maxWords ? `${words - maxWords} de trop` : words < start ? `encore ${start - words}${maxWords ? `, jusqu’à ${maxWords}` : ""}` : minWords ? `bonne longueur${maxWords ? `, ${minWords} à ${maxWords}` : ""}` : "longueur conseillée atteinte";
  const found = connectors ? connectorsIn(text) : [];
  return (
    <div className={`${s.wrap} ${compact ? s.compact : ""}`} ref={scope}>
      <label className={`${s.paper} ${under ? s.layered : ""}`}>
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
      <AccentKeyboard
        scope={scope}
        suggestionsKey={suggestionsKey}
        suggestionContext={suggestionContext}
        look="workshop"
        disabled={disabled}
        onInsert={(value) => onText(value)}
      />
      <footer className={s.foot}>
        {meter ?? (
          <div className={s.length} data-out={outOfRange || undefined}>
            <svg viewBox="14 14 268 88" aria-hidden="true">
              <path pathLength={1} d={HAND} />
              <path pathLength={1} d={HAND} style={{ strokeDashoffset: 1 - (start ? Math.min(1, words / start) : 0) }} />
            </svg>
            <p>
              <span><b>{words}</b> mots</span>
              {said && <small>{said}</small>}
            </p>
            <progress className={s.srOnly} aria-label="Longueur du texte" value={Math.min(words, Math.max(words, goal))} max={Math.max(words, goal)} />
          </div>
        )}
        {connectors && (
          <Popover label="Vos connecteurs" align="start" trigger={(props) => <ControlButton {...props} variant="quiet" size="row" icon={<ConnectorIcon size={iconSize.md} aria-hidden="true" />}>{found.length} {found.length === 1 ? "lien" : "liens"}</ControlButton>}>
            <div className={s.links}>
              {found.length ? <><strong>Ce qui relie vos idées</strong><ul>{found.map((item) => <li key={item}>{item}</li>)}</ul></> : <p>Reliez vos idées : d’abord, ensuite, parce que…</p>}
            </div>
          </Popover>
        )}
        {(status || tools || action) && (
          <span className={s.end}>
            {status && <span className={s.saved}><SaveIcon size={iconSize.sm} aria-hidden="true" /><span>{status}</span></span>}
            {tools}
            {action}
          </span>
        )}
      </footer>
    </div>
  );
}
