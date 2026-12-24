// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { ErrorMessage, ManualExchange } from "@/components/ui";
import Popover, { MenuItem } from "@/components/ui/Popover";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { AiIcon, CloseIcon, ConfirmIcon, ContinueIcon, DisclosureIcon, LoadingIcon, LockedIcon, PlayIcon, RefreshIcon, SelectManyIcon, SeriesIcon, ThemeIcon, iconSize, vocabularyThemeIcons } from "@/components/ui/icons";
import { lexicalMatches } from "@/lib/lexical-match";
import type { WordDetails } from "@/lib/vocabulary";
import InteractiveText from "../InteractiveText";
import { English, Main, Tool } from "./Bits";
import { plain, type Word } from "./model";
import { SERIES_CATEGORIES } from "./themes";
import { useSeriesMaker, type SeriesMaker, type SeriesRequest } from "./useSeriesMaker";
import s from "./Words.module.css";
import m from "./Series.module.css";

const SIZES = [5, 8, 10, 15, 20];
const KINDS: [string | null, string][] = [[null, "mots variés"], ["nouns", "noms"], ["verbs", "verbes"], ["adjectives", "adjectifs"], ["adverbs", "adverbes"], ["connectors", "connecteurs"], ["expressions", "expressions"]];
const IDEAS: [string, string][] = [["me présenter et parler de ma famille", "personal"], ["commander au restaurant", "food"], ["chercher un appartement", "housing"], ["faire connaissance avec un collègue", "work"], ["prendre rendez-vous chez le médecin", "health"], ["prendre le train", "transport"]];
/** A word of the sentence that is a choice: press it, pick another. */
function Slot({ value, label, options, onChoose }: { value: string; label: string; options: string[]; onChoose: (value: string) => void }) {
  return (
    <Popover kind="menu" align="start" label={label} trigger={(props) => <SurfaceButton {...props} className={m.slot} aria-label={`${label} : ${value}`}>{value}<DisclosureIcon size={iconSize.md} aria-hidden="true" /></SurfaceButton>}>
      {(close) => options.map((option) => <MenuItem key={option} icon={option === value ? <ConfirmIcon size={iconSize.md} /> : <SeriesIcon size={iconSize.md} />} onClick={() => { onChoose(option); close(); }}>{option}</MenuItem>)}
    </Popover>
  );
}
/** « Je voudrais 8 mots variés pour commander au restaurant »: the whole request in one sentence. */
export function Creator({ words, maker, first, onShow, embedded = false }: { words: Word[]; maker: SeriesMaker; first?: Partial<SeriesRequest>; onShow: () => void; /** In the window of an activity: no theme list, the subject is the activity’s. */ embedded?: boolean }) {
  const [subject, setSubject] = useState(first?.theme ?? "");
  const [count, setCount] = useState(first?.count ?? 8);
  const [kind, setKind] = useState(KINDS.find(([id]) => id === first?.focus)?.[1] ?? KINDS[0][1]);
  const [instructions, setInstructions] = useState(first?.instructions ?? "");
  const [more, setMore] = useState(false);
  const least = first?.required?.length ?? 0;
  const { job } = maker;
  const [all, setAll] = useState(false);
  const [theme, setTheme] = useState("");
  const opened = SERIES_CATEGORIES.find((item) => item.id === theme);
  const typed = plain(subject.trim());
  const known = SERIES_CATEGORIES.some((item) => item.situations.includes(subject));
  const situations = theme ? opened!.situations : typed && !known ? SERIES_CATEGORIES.flatMap((item) => item.situations.filter((situation) => plain(`${situation} ${item.label} ${item.terms.join(" ")}`).includes(typed))) : [];
  const choose = (next: string) => { setSubject(next); setAll(false); };
  return (
    <section className={m.creator} aria-label="Créer une série">
      <div className={m.sentence}>
        <p>
          Je voudrais <Slot label="Nombre de mots" value={String(count)} options={[...new Set([...SIZES, count])].filter((size) => size >= least).sort((a, b) => a - b).map(String)} onChoose={(next) => setCount(Number(next))} /> <Slot label="Types de mots" value={kind} options={KINDS.map(([, label]) => label)} onChoose={setKind} /> pour
        </p>
        <label>
          <input value={subject} maxLength={150} aria-label="Sujet de la série" placeholder="un sujet, ou laissez l’IA choisir" autoComplete="off" onChange={(event) => { setSubject(event.target.value); setTheme(""); setAll(event.target.value.trim().length > 2); }} />
          {subject && <SurfaceButton aria-label="Effacer le sujet" onClick={() => { setSubject(""); setAll(false); }}><CloseIcon size={iconSize.lg} /></SurfaceButton>}
        </label>
      </div>
      {!all ? (
        <div className={m.ideas} role="group" aria-label="Idées de sujets">
          {IDEAS.map(([idea, id]) => { const Icon = vocabularyThemeIcons[id]; return <SurfaceButton key={idea} aria-pressed={subject === idea} onClick={() => choose(idea)}><i><Icon size={iconSize.md} /></i>{idea}</SurfaceButton>; })}
        </div>
      ) : (
        <div className={m.browse}>
          <div className={m.themes} role="group" aria-label="Thèmes">
            {SERIES_CATEGORIES.map((item) => { const Icon = vocabularyThemeIcons[item.id] ?? ThemeIcon; return <SurfaceButton key={item.id} aria-pressed={theme === item.id} onClick={() => setTheme(theme === item.id ? "" : item.id)}><Icon size={iconSize.md} />{item.label}<small>{words.filter((word) => word.themes.includes(item.id)).length}</small></SurfaceButton>; })}
          </div>
          {(theme || typed) && (
            <div className={m.situations} role="group" aria-label="Situations">
              {opened?.broadTheme && <SurfaceButton onClick={() => choose(opened.broadTheme!)}><b>Tout le thème</b><span>{opened.broadTheme}</span></SurfaceButton>}
              {[...new Set(situations)].slice(0, more ? undefined : 12).map((item) => <SurfaceButton key={item} onClick={() => choose(item)}>{item}</SurfaceButton>)}
              {!more && new Set(situations).size > 12 && <SurfaceButton onClick={() => setMore(true)}>Voir les {new Set(situations).size - 12} autres</SurfaceButton>}
              {!situations.length && <p>Aucune situation toute prête : votre texte servira de sujet.</p>}
            </div>
          )}
        </div>
      )}
      {least > 0 && <p className={m.locked}><LockedIcon size={iconSize.md} aria-hidden="true" /><span>Avec les mots de l’activité : <b lang="fr">{first!.required!.join(", ")}</b></span></p>}
      {(first?.instructions || instructions) && <label className={m.goal}><span>Objectif du programme</span><textarea rows={2} maxLength={4000} value={instructions} onChange={(event) => setInstructions(event.target.value)} /></label>}
      <footer className={s.foot}>
        {!embedded && <Tool icon={all ? <CloseIcon size={iconSize.md} /> : <ThemeIcon size={iconSize.md} />} aria-expanded={all} onClick={() => setAll(!all)}>{all ? "Fermer les thèmes" : "Tous les thèmes et situations"}</Tool>}
        {maker.manual && !job && <small>Avec votre compte IA : une demande à copier, une réponse à coller</small>}
        {job ? <Main icon={job.state === "busy" ? <LoadingIcon size={iconSize.lg} className="motion-turn" /> : <ConfirmIcon size={iconSize.lg} />} onClick={onShow}>{job.state === "busy" ? `Votre série se prépare : ${job.prepared} sur ${job.request.count}` : job.state === "ready" ? "Votre série est prête" : "Reprendre la série"}</Main>
          : <Main icon={<AiIcon size={iconSize.lg} />} disabled={!maker.ready || subject.trim().length === 1} onClick={() => { void maker.start({ theme: subject.trim(), count, focus: KINDS.find(([, label]) => label === kind)?.[0] ?? null, instructions: instructions.trim() || undefined, required: first?.required }); onShow(); }}>Créer la série</Main>}
      </footer>
    </section>
  );
}
/** One window from the first word to the choice: each word has its tile, which fills in where it stands. */
export function Making({ maker, onClose }: { maker: SeriesMaker; onClose: () => void }) {
  const frame = useRef<HTMLDialogElement>(null);
  const [off, setOff] = useState<Set<string>>(new Set());
  const [shown, setShown] = useState("");
  const [response, setResponse] = useState("");
  const { job, saving } = maker;
  useEffect(() => { const dialog = frame.current; if (dialog && !dialog.open) dialog.showModal(); }, []);
  if (!job) return null;
  const { request, words, state } = job;
  const ready = state === "ready";
  const required = request.required ?? [];
  const matches = (wanted: string, word: WordDetails) => lexicalMatches(wanted, [{ ...word, detailsJson: JSON.stringify(word) }]).length > 0;
  const locked = new Set(words.filter((word) => required.some((wanted) => matches(wanted, word))).map((word) => word.french));
  const missing = ready ? required.filter((wanted) => !words.some((word) => matches(wanted, word))) : [];
  const kept = words.filter((word) => locked.has(word.french) || !off.has(word.french));
  const word = words.find((item) => item.french === shown) ?? words[0];
  const flip = (id: string) => setOff((old) => { const next = new Set(old); if (!next.delete(id)) next.add(id); return next; });
  const again = () => { setOff(new Set()); setShown(""); void maker.start(request); };
  const found = Math.max(job.making.length, job.prepared);
  return (
    <dialog ref={frame} className={`${s.look} ${s.window} ${m.making}`} aria-label="Préparation de la série" onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); onClose(); }}>
      <div className={s.windowFrame}>
        <TooltipButton tooltip={state === "busy" ? "Continuer en arrière-plan" : "Fermer"} aria-label="Fermer" className={`${s.mark} ${s.windowClose}`} onClick={onClose}><CloseIcon size={iconSize.lg} /></TooltipButton>
        <header className={m.makingHead}>
          <h2>{ready ? (missing.length ? "Il manque des mots de l’activité" : "Quels mots gardez-vous ?") : state === "failed" ? "La série s’est arrêtée" : state === "manual" ? "Avec votre compte IA" : found < request.count ? "On choisit vos mots" : "On écrit leurs fiches"}</h2>
          <p>{missing.length ? `À compléter : ${missing.join(", ")}` : request.theme || "Un sujet choisi par l’IA"}</p>
        </header>
        {state === "manual" ? <div className={s.panelBody}><ManualExchange prompt={job.prompt ?? ""} response={response} setResponse={setResponse} /></div> : (
          <div className={m.makingBody} data-ready={ready || undefined}>
            <ul>
              {ready ? words.map((item) => (
                <li key={item.french} data-state="done">
                  <SurfaceButton role="checkbox" aria-checked={locked.has(item.french) || !off.has(item.french)} disabled={locked.has(item.french) || saving} aria-label={`Garder ${item.french}${locked.has(item.french) ? ", mot de l’activité" : ""}`} onClick={() => flip(item.french)}><i className={s.tick} data-on={locked.has(item.french) || !off.has(item.french) || undefined}>{locked.has(item.french) ? <LockedIcon size={iconSize.md} /> : <ConfirmIcon size={iconSize.md} />}</i></SurfaceButton>
                  <SurfaceButton aria-current={word?.french === item.french || undefined} onClick={() => setShown(item.french)}><b lang="fr">{item.french}</b><English>{item.english}</English></SurfaceButton>
                </li>
              )) : Array.from({ length: request.count }, (_, index) => {
                const item = job.making[index], done = item ? item.done : index < job.prepared;
                return (
                  <li key={index} data-state={done ? "done" : item ? "found" : "wait"}>
                    <div>{item ? <b lang="fr">{item.word}</b> : <span className={s.lines} aria-hidden="true"><i style={{ width: "62%", "--n": index } as CSSProperties} /><i style={{ width: "44%", "--n": index + 1 } as CSSProperties} /></span>}</div>
                    {done && <ConfirmIcon size={iconSize.md} aria-label="Fiche prête" />}
                  </li>
                );
              })}
            </ul>
            {ready && word && (
              <aside key={word.french}>
                <small>{word.partOfSpeech} · {word.cefrLevel}</small>
                <h3 lang="fr">{word.french}</h3>
                <English>{word.english}</English>
                <p lang="fr"><InteractiveText text={word.definitionFrench} /></p>
                {word.examples[0] && <blockquote lang="fr"><InteractiveText text={word.examples[0].french} targetWord={word.french} clickToOpen={false} /></blockquote>}
              </aside>
            )}
          </div>
        )}
        {job.error && <div className={m.problem}><ErrorMessage message={job.error} report="Vocabulary: daily words" /></div>}
        <footer className={s.foot} role="status">
          {ready ? (
            <>
              <Tool icon={<RefreshIcon size={iconSize.md} />} disabled={saving} onClick={again}>D’autres mots</Tool>
              {locked.size < words.length && <Tool icon={<SelectManyIcon size={iconSize.md} />} disabled={saving} onClick={() => setOff(off.size ? new Set() : new Set(words.map((item) => item.french)))}>{off.size ? "Tout garder" : locked.size ? "Seulement ceux de l’activité" : "Tout retirer"}</Tool>}
              <Main disabled={!kept.length || saving} icon={saving ? <LoadingIcon size={iconSize.lg} className="motion-turn" /> : undefined} onClick={() => void maker.save(kept)}>{saving ? "Enregistrement" : kept.length ? `Garder ${kept.length} mot${kept.length > 1 ? "s" : ""} et ouvrir` : "Choisissez un mot"}</Main>
            </>
          ) : state === "failed" ? (
            <><Tool icon={<CloseIcon size={iconSize.md} />} onClick={() => { maker.forget(); onClose(); }}>Abandonner</Tool><Main icon={<PlayIcon size={iconSize.lg} />} onClick={() => void maker.start(request, job)}>Reprendre</Main></>
          ) : state === "manual" ? (
            <><Tool icon={<CloseIcon size={iconSize.md} />} onClick={() => { maker.forget(); onClose(); }}>Abandonner</Tool><Main disabled={!response.trim()} onClick={() => { const pasted = response; setResponse(""); void maker.start(request, job, pasted); }}>Voir les mots</Main></>
          ) : (
            <><strong>{job.prepared ? `${job.prepared} fiche${job.prepared > 1 ? "s" : ""} sur ${request.count}` : found ? `${found} mots sur ${request.count}` : "On cherche des mots pour vous"}</strong><Main icon={<ContinueIcon size={iconSize.lg} />} onClick={onClose}>Continuer pendant ce temps</Main></>
          )}
        </footer>
      </div>
    </dialog>
  );
}
/** From an activity: the same sentence and the same window, with the activity's own words locked in. */
export function ActivitySeriesMaker({ theme, instructions, required, onCreated, onClose }: { theme: string; instructions: string; required: string[]; onCreated: (id: string) => void | Promise<void>; onClose: () => void }) {
  const maker = useSeriesMaker(onCreated);
  const frame = useRef<HTMLDialogElement>(null);
  const [making, setMaking] = useState(false);
  useEffect(() => { const dialog = frame.current; if (dialog && !dialog.open) dialog.showModal(); }, []);
  return createPortal(
    <dialog ref={frame} className={`${s.look} ${s.window} ${m.asking}`} aria-label="Créer une série pour cette activité" onCancel={(event) => { if (event.target !== event.currentTarget) return; event.preventDefault(); onClose(); }}>
      <div className={s.windowFrame}>
        <TooltipButton tooltip="Fermer" aria-label="Fermer" className={`${s.mark} ${s.windowClose}`} onClick={onClose}><CloseIcon size={iconSize.lg} /></TooltipButton>
        <Creator embedded words={[]} maker={maker} first={{ theme, instructions, required, count: Math.max(required.length, 5) }} onShow={() => setMaking(true)} />
      </div>
      {making && maker.job && <Making maker={maker} onClose={() => setMaking(false)} />}
    </dialog>,
    document.body,
  );
}
