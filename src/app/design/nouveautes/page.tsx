// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type CSSProperties, type ReactNode } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { ShelfMark } from "@/components/ui/GlassMarks";
import { MarkLook } from "@/components/ui/mark-look-context";
import Story from "./Story";
import PageWash from "@/components/ui/PageWash";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { CloseIcon, ConfirmIcon, DeleteIcon, ExpandIcon, NextIcon, PreviousIcon, UndoIcon, iconSize } from "@/components/ui/icons";
import Drawing from "./drawings";
import s from "./page.module.css";

/* A sample: an update told in « Messages », three ways, with the real changes of this one. */
const md = { size: iconSize.md, "aria-hidden": true } as const;
type Change = { id: string; tone: string; title: string; text: string };
type Update = { version: string; when: string; title: string; changes: Change[] };
const UPDATES: Update[] = [
  {
    version: "2.0.14", when: "aujourd’hui", title: "Des ateliers tout neufs",
    changes: [
      { id: "workshop", tone: "var(--skill-vocabulary)", title: "Des ateliers tout neufs", text: "Un chemin clair, chaque jeu redessiné, et la vraie page d’écriture à la fin." },
      { id: "popup", tone: "var(--tint-flag-a)", title: "Tout se réduit", text: "Une activité se prépare ? Réduisez la fenêtre et continuez ailleurs." },
      { id: "correction", tone: "var(--skill-reading)", title: "Corrigé sur place", text: "La bonne réponse apparaît là où vous avez répondu, avec sa preuve dans le texte." },
      { id: "rings", tone: "var(--skill-grammar)", title: "Vos essais d’un coup d’œil", text: "Un anneau montre ce qui est fini, commencé ou à faire." },
      { id: "menu", tone: "var(--tint-flag-b)", title: "Un menu à votre goût", text: "Complet, en cercle ou en colonne fine : trois façons de l’afficher." },
    ],
  },
  { version: "2.0.13", when: "22 décembre", title: "Des activités prêtes plus vite", changes: [{ id: "rings", tone: "var(--skill-listening)", title: "Des activités prêtes plus vite", text: "Seul ce qui était faux est réécrit : l’attente est plus courte." }] },
  { version: "2.0.12", when: "21 décembre", title: "Recopier pour retenir", changes: [{ id: "correction", tone: "var(--skill-writing)", title: "Recopier pour retenir", text: "En écriture, recopiez un exemple phrase par phrase, sans le modèle sous les yeux." }] },
];
const tone = (value: string) => ({ "--tone": value, "--control-tint": value }) as CSSProperties;

/** The window: one update open, the others folded on a line each, then what is still to come. */
function Window({ name, note, draw }: { name: string; note: string; draw: (changes: Change[]) => ReactNode }) {
  const [reading, setReading] = useState(false);
  const [list, setList] = useState(UPDATES), [open, setOpen] = useState(UPDATES[0].version), [gone, setGone] = useState<Update | null>(null);
  const remove = (one: Update) => {
    setList(list.filter((item) => item !== one));
    setGone(one);
  };
  const bin = (one: Update) => <ControlButton variant="icon" tooltip="Supprimer" aria-label={`Supprimer : ${one.title}`} onClick={() => remove(one)}><DeleteIcon {...md} /></ControlButton>;
  return (
    <figure className={s.option}>
      <figcaption><b>{name}</b>{note}</figcaption>
      <section className={s.window} aria-label={name}>
        <header><h2>Messages</h2><ControlButton variant="icon" tooltip="Fermer"><CloseIcon {...md} /></ControlButton></header>
        <ul className={s.list}>
          {list.map((one) =>
            one.version === open ? (
              <li key={one.version} className="motion-fade-in">
                <div className={s.head}>
                  <span><b>Mise à jour {one.version}</b><small>{one.when}</small></span>
                  <ControlGroup bare aria-label={`Actions : ${one.title}`}>
                    <ControlButton variant="icon" tooltip="Ranger" aria-label={`Ranger : ${one.title}`} onClick={() => setOpen("")}><ConfirmIcon {...md} /></ControlButton>
                    {bin(one)}
                  </ControlGroup>
                </div>
                {draw(one.changes)}
                <div className={s.more}><ControlButton variant="primary" size="row" icon={<ExpandIcon {...md} />} onClick={() => setReading(true)}>Tout voir en détail</ControlButton></div>
              </li>
            ) : (
              <li key={one.version} className={s.folded}>
                <SurfaceButton onClick={() => setOpen(one.version)}><b>{one.title}</b><small>{one.when}</small></SurfaceButton>
                <ControlGroup bare>{bin(one)}</ControlGroup>
              </li>
            ),
          )}
        </ul>
        {gone && <p className={s.undo} role="status">Message supprimé<ControlButton size="row" icon={<UndoIcon {...md} />} onClick={() => { setList(UPDATES.filter((item) => item === gone || list.includes(item))); setGone(null); }}>Annuler</ControlButton></p>}
        <aside className={s.soon}>
          <i aria-hidden="true">{["var(--skill-speaking)", "var(--tint-flag-a)", "var(--skill-reading)"].map((one) => <u key={one} style={tone(one)} />)}</i>
          <span><b>Bientôt, vos conversations</b><small>Écrire à d’autres apprenants et à des enseignants, en français.</small></span>
        </aside>
      </section>
      <Story open={reading} onClose={() => setReading(false)} />
    </figure>
  );
}

/** 1. One change at a time, its drawing large. */
function Slides({ changes }: { changes: Change[] }) {
  const [index, setIndex] = useState(0), one = changes[index];
  return (
    <article className={s.slide} style={tone(one.tone)}>
      <div key={one.id} className="motion-fade-in">
        <figure><Drawing name={one.id} /></figure>
        <h3>{one.title}</h3>
        <p>{one.text}</p>
      </div>
      {changes.length > 1 && <footer>
        <ol>{changes.map((item, at) => <li key={item.id}><SurfaceButton aria-label={`Nouveauté ${at + 1} : ${item.title}`} aria-current={at === index || undefined} onClick={() => setIndex(at)} /></li>)}</ol>
        <ControlGroup aria-label="Parcourir les nouveautés">
          <ControlButton variant="icon" tooltip="Précédente" disabled={!index} onClick={() => setIndex(index - 1)}><PreviousIcon {...md} /></ControlButton>
          <ControlButton variant="icon" tooltip="Suivante" disabled={index === changes.length - 1} onClick={() => setIndex(index + 1)}><NextIcon {...md} /></ControlButton>
        </ControlGroup>
      </footer>}
    </article>
  );
}
/** 2. All of them at once, a drawing and a line each. */
function Lines({ changes }: { changes: Change[] }) {
  return (
    <article className={s.lines}>
      <ul>{changes.map((one) => <li key={one.id} style={tone(one.tone)}><SurfaceButton><i><Drawing name={one.id} /></i><span><b>{one.title}</b><small>{one.text}</small></span></SurfaceButton></li>)}</ul>
    </article>
  );
}
/** 3. A poster: tiles to press; the one pressed says more. */
function Poster({ changes }: { changes: Change[] }) {
  const [open, setOpen] = useState(changes[0].id);
  return (
    <article className={s.poster}>
      {changes.map((one) => (
        <SurfaceButton key={one.id} style={tone(one.tone)} aria-expanded={open === one.id} onClick={() => setOpen(one.id)}>
          <Drawing key={open === one.id ? "on" : "off"} name={one.id} />
          <b>{one.title}</b>
          {open === one.id && <small className="motion-fade-in">{one.text}</small>}
        </SurfaceButton>
      ))}
    </article>
  );
}

/** The row at the foot when a message waits: the bell keeps its count, the envelope says it its own way. */
function Signal({ name, note, kind }: { name: string; note: string; kind: "count" | "word" }) {
  return (
    <figure className={s.option}>
      <figcaption><b>{name}</b>{note}</figcaption>
      <MarkLook.Provider value="drawn"><div className={s.row}>
        <i style={tone("var(--tint-flag-a)")}><ShelfMark kind="bell" /><em>9</em></i>
        <i style={tone("var(--tint-flag-b)")} data-lit={kind === "word" || undefined}><ShelfMark kind="mail" open={kind === "word"} />{kind === "count" ? <em>1</em> : <b>Nouveau</b>}</i>
      </div></MarkLook.Provider>
    </figure>
  );
}

export default function Nouveautes() {
  return (
    <div className={s.page}>
      <PageWash skill="reading" />
      <div className={s.signals}>
        <Signal name="A · Le chiffre" note="Comme la cloche : combien de messages attendent" kind="count" />
        <Signal name="B · Le mot" note="Différent de la cloche : l’enveloppe s’ouvre et dit « Nouveau »" kind="word" />
      </div>
      <div className={s.options}>
        <Window name="1 · Une à la fois" note="Un grand dessin, une phrase" draw={(changes) => <Slides changes={changes} />} />
        <Window name="2 · Tout d’un coup" note="La liste, un dessin par ligne" draw={(changes) => <Lines changes={changes} />} />
        <Window name="3 · L’affiche" note="Touchez une image pour en savoir plus" draw={(changes) => <Poster changes={changes} />} />
      </div>
    </div>
  );
}
