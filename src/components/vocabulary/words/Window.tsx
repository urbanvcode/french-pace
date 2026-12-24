// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { CloseIcon, LoadingIcon, RestartIcon, SaveWordIcon, iconSize } from "@/components/ui/icons";
import { About, English, Main, Frequency, Listen, Pronunciation, Say, Tool, useSound } from "./Bits";
import { FREQUENT, near, toWord } from "./model";
import { UpdatePanel } from "./Parts";
import type { Words } from "./useWords";
import { ErrorMessage, ManualExchange } from "@/components/ui";
import { wordHighlightForms } from "@/lib/vocabulary-tile";
import InteractiveText from "../InteractiveText";
import { Lit } from "./FichePages";
import s from "./Words.module.css";

const Lines = ({ widths }: { widths: number[] }) => <span className={s.lines} aria-hidden="true">{widths.map((width, index) => <i key={index} style={{ width: `${width}%`, "--n": index } as CSSProperties} />)}</span>;
const Part = ({ title, order, children }: { title: string; order: number; children: ReactNode }) => (
  <section style={{ "--n": order } as CSSProperties}>
    <h3>{title}</h3>
    {children}
  </section>
);

/** A word that is not in the dictionary yet: its card is there at once, and fills in where the word stands. */
function NewWord({ w }: { w: Words }) {
  const panel = w.panel?.kind === "lookup" ? w.panel : null;
  const [response, setResponse] = useState("");
  const details = panel?.found?.details;
  const word = toWord({ id: "new", saved: false, french: details?.french ?? "", english: details?.english ?? "", definitionFrench: details?.definitionFrench ?? null, grammarFrench: null, partOfSpeech: details?.partOfSpeech ?? null, cefrLevel: details?.cefrLevel ?? "", notes: null, contextSentence: null, learned: false, repetitions: 0, details: details ?? null });
  const sound = useSound(word.french);
  if (!panel) return null;
  const { state, query, saving } = panel;
  const found = state === "found";
  const title = found ? word.french : query;
  const close = query ? near(query, FREQUENT).filter((item) => item.french !== word.french).slice(0, 3) : [];
  return (
    <div className={s.newWord} data-state={state} aria-busy={state === "busy"}>
      <div className={s.newSide}>
        {found && panel.corrected && <p className={s.corrected}>Vous vouliez dire…</p>}
        <h2 style={{ "--letters": Math.max(7, ...title.split(/[\s-]/).map((part) => part.length)) } as CSSProperties} lang="fr">
          {found ? <Say word={word} sound={sound} big /> : title ? [...title].map((letter, index) => <span key={index} style={{ "--n": index } as CSSProperties}>{letter}</span>) : <Lines widths={[80, 55]} />}
        </h2>
        {found ? (
          <>
            <Pronunciation word={word} />
            <English>{word.english}</English>
            <div className={s.newAbout}><About word={word} /><Frequency word={word} /></div>
            <span className={s.marks}><Listen sound={sound} name={word.french} /></span>
          </>
        ) : state === "busy" ? <Lines widths={[45, 70]} /> : null}
      </div>
      <div className={s.newMain}>
        {state === "failed" ? (
          <Part title="Ce mot n’a pas pu être préparé" order={0}><ErrorMessage message={panel.error || "Le service n’a pas répondu."} report="Vocabulary: dictionary search" /></Part>
        ) : state === "manual" ? (
          <Part title="Avec votre compte IA" order={0}>
            <ManualExchange prompt={panel.prompt ?? ""} response={response} setResponse={setResponse} />
          </Part>
        ) : (
          <>
            <Part title="Le sens" order={0}>{found ? <p className={s.foundMeaning} lang="fr"><InteractiveText text={word.meaning} clickToOpen /></p> : <Lines widths={[96, 62]} />}</Part>
            <Part title="Dans une phrase" order={1}>
              {found ? <ul>{details?.examples.slice(0, 2).map((item) => <li key={item.french}><span lang="fr"><Lit word={word.french} forms={wordHighlightForms(details ?? null, word.kind)}><InteractiveText text={item.french} targetWord={word.french} clickToOpen /></Lit></span><English>{item.english}</English></li>)}</ul> : <Lines widths={[78, 52, 84, 58]} />}
            </Part>
          </>
        )}
        {(found || state === "failed") && close.length > 0 && (
          <Part title="Vous pensiez à un autre mot ?" order={2}>
            <div className={s.others}>{close.map((item) => <SurfaceButton key={item.id} onClick={() => void w.lookup(item.french)}><b lang="fr">{item.french}</b><English>{item.english}</English></SurfaceButton>)}</div>
          </Part>
        )}
      </div>
      {found && panel.error && <ErrorMessage message={panel.error} report="Vocabulary: save a word" />}
      <footer className={s.foot} role="status">
        {state === "busy" && <strong>{query ? "On prépare la fiche de ce mot" : panel.doing ? `On prépare « ${panel.doing} »` : "On vous choisit un mot nouveau"}</strong>}
        {found && <><strong>{saving ? "Le mot rejoint votre dictionnaire" : "Pas encore dans vos mots"}</strong><Main disabled={saving} icon={saving ? <LoadingIcon size={iconSize.lg} className="motion-turn" /> : <SaveWordIcon size={iconSize.lg} />} onClick={() => void w.keep()}>{saving ? "Enregistrement" : "Ajouter à mes mots"}</Main></>}
        {state === "failed" && <><Main icon={<RestartIcon size={iconSize.lg} />} onClick={() => void (query ? w.lookup(query) : w.discover(panel.draft))}>Réessayer</Main></>}
        {state === "manual" && <Main disabled={!response.trim()} onClick={() => { const pasted = response; setResponse(""); void (query ? w.lookup(query, pasted) : w.discover(panel.draft, pasted)); }}>Afficher le mot</Main>}
      </footer>
    </div>
  );
}
/** One window in the middle of the screen, for a word being prepared and for the update of the cards. */
export default function Window({ w }: { w: Words }) {
  const frame = useRef<HTMLDialogElement>(null);
  const open = w.panel?.kind === "lookup" || w.panel?.kind === "update";
  useEffect(() => {
    if (open) frame.current?.showModal();
    else frame.current?.close();
  }, [open]);
  const close = w.closePanel;
  return (
    <dialog ref={frame} className={`${s.look} ${s.window}`} aria-label={w.panel?.kind === "update" ? "Mettre les fiches à jour" : "Un nouveau mot"} onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); close(); }} onClick={(event) => event.target === event.currentTarget && close()}>
      {open && (
        <div className={s.windowFrame}>
          <TooltipButton tooltip="Fermer" aria-label="Fermer" className={`${s.mark} ${s.windowClose}`} onClick={close}><CloseIcon size={iconSize.lg} /></TooltipButton>
          {w.panel?.kind === "update" ? <UpdatePanel w={w} scope={w.panel.scope} /> : <NewWord w={w} />}
        </div>
      )}
    </dialog>
  );
}
