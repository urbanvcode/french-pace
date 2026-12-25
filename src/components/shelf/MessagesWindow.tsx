// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon, DeleteIcon, ExpandIcon, NextIcon, PreviousIcon, UndoIcon, iconSize } from "@/components/ui/icons";
import { told, type AppChange, type AppMessage } from "@/lib/app-messages";
import UpdateDrawing from "./UpdateDrawing";
import type { Messages } from "./useMessages";
import s from "./Messages.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
export const toned = (value: string) => ({ "--tone": value, "--control-tint": value }) as CSSProperties;
export const messageDay = (date: string, english: boolean) => { const today = new Date().toLocaleDateString("en-CA"); return date === today ? (english ? "today" : "aujourd’hui") : new Intl.DateTimeFormat(english ? "en-GB" : "fr-FR", { day: "numeric", month: "long" }).format(new Date(`${date}T12:00:00`)); };
export const versionName = (version: string, english: boolean) => `${english ? "Update" : "Mise à jour"} ${version.replace("+", ".")}`;
/** Every message can be read in French or in English; the choice is kept for the next ones. */
export const LanguageSwitch = ({ english, onChange }: { english: boolean; onChange: (english: boolean) => void }) => (
  <div className={s.language} role="group" aria-label="Langue du message">
    <SurfaceButton lang="fr" aria-pressed={!english} onClick={() => onChange(false)}>Français</SurfaceButton>
    <SurfaceButton lang="en" aria-pressed={english} onClick={() => onChange(true)}>English</SurfaceButton>
  </div>
);

/** One update open, the others folded in a small card each, then what is still to come. Every message can be put away or deleted. */
export default function MessagesWindow({ messages, onStory }: { messages: Messages; onStory: (message: AppMessage) => void }) {
  const { list, remove, restore, english, setEnglish } = messages, name = (one: AppMessage) => (english ? one.en : one.title), lang = english ? "en" : "fr", [open, setOpen] = useState(list[0]?.version ?? ""), [gone, setGone] = useState<AppMessage | null>(null);
  const bin = (one: AppMessage) => <ControlButton variant="icon" tooltip="Supprimer" aria-label={`Supprimer : ${one.title}`} onClick={() => { remove(one.version); setGone(one); }}><DeleteIcon {...md} /></ControlButton>;
  return (
    <div className={s.window}>
      <ul className={s.list}>
        {list.map((one) => one.version === open ? (
          <li key={one.version} className="motion-fade-in" data-message={one.version}>
            <div className={s.head}>
              <span lang={lang}><b>{versionName(one.version, english)}</b><small>{messageDay(one.date, english)}</small></span>
              <ControlGroup bare aria-label={`Actions : ${one.title}`}><ControlButton variant="icon" tooltip="Ranger" aria-label={`Ranger : ${one.title}`} onClick={() => setOpen("")}><ConfirmIcon {...md} /></ControlButton>{bin(one)}</ControlGroup>
            </div>
            <Slides changes={one.changes} english={english} onEnglish={setEnglish} />
            <div className={s.more}><ControlButton variant="primary" size="row" icon={<ExpandIcon {...md} />} onClick={() => onStory(one)}>{english ? "See it in detail" : "Tout voir en détail"}</ControlButton></div>
          </li>
        ) : (
          <li key={one.version} className={s.folded} style={toned(one.changes[0].tone)} data-message={one.version}>
            <SurfaceButton onClick={() => setOpen(one.version)}><i aria-hidden="true"><UpdateDrawing name={one.changes[0].drawing} /></i><span lang={lang}><b>{name(one)}</b><small>{versionName(one.version, english)} · {messageDay(one.date, english)}</small></span></SurfaceButton>
            <ControlGroup bare>{bin(one)}</ControlGroup>
          </li>
        ))}
      </ul>
      {gone && <p className={s.undo} role="status">Message supprimé<ControlButton size="row" icon={<UndoIcon {...md} />} onClick={() => { restore(gone.version); setGone(null); }}>Annuler</ControlButton></p>}
      <aside className={s.soon} data-messages-later>
        <i aria-hidden="true">{["var(--skill-speaking)", "var(--tint-flag-a)", "var(--skill-reading)"].map((tone) => <u key={tone} style={toned(tone)} />)}</i>
        <span lang={lang}><b>{english ? "Soon, your conversations" : "Bientôt, vos conversations"}</b><small>{english ? "Write to other learners and to teachers, in French." : "Écrire à d’autres apprenants et à des enseignants, en français."}</small></span>
      </aside>
    </div>
  );
}
/** One change at a time, its drawing large. */
function Slides({ changes, english, onEnglish }: { changes: AppChange[]; english: boolean; onEnglish: (english: boolean) => void }) {
  const [at, setAt] = useState(0), one = changes[at], { title, text } = told(one, english);
  return (
    <article className={s.slide} style={toned(one.tone)}>
      <LanguageSwitch english={english} onChange={onEnglish} />
      <div key={one.title} className="motion-fade-in"><figure><UpdateDrawing name={one.drawing} /></figure><div lang={english ? "en" : "fr"}><h3>{title}</h3><p>{text}</p></div></div>
      {changes.length > 1 && (
        <footer>
          <ol>{changes.map((item, index) => <li key={item.title}><SurfaceButton aria-label={`Nouveauté ${index + 1} : ${item.title}`} aria-current={index === at || undefined} onClick={() => setAt(index)} /></li>)}</ol>
          <ControlGroup aria-label="Parcourir les nouveautés"><ControlButton variant="icon" tooltip="Précédente" disabled={!at} onClick={() => setAt(at - 1)}><PreviousIcon {...md} /></ControlButton><ControlButton variant="icon" tooltip="Suivante" disabled={at === changes.length - 1} onClick={() => setAt(at + 1)}><NextIcon {...md} /></ControlButton></ControlGroup>
        </footer>
      )}
    </article>
  );
}
