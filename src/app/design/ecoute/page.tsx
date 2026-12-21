// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState, type ReactNode } from "react";
import { Rows } from "@/app/design/atelier/parts";
import { CardName } from "@/components/atelier/CardParts";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import DeckCard, { StepDots } from "@/components/ui/DeckCard";
import PageWash from "@/components/ui/PageWash";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import {
  BySpeakerIcon, ConfirmIcon, CorrectIcon, DictationIcon, HintIcon, ListenIcon, LoadingIcon, NextIcon, RestartIcon, SlowIcon, StopIcon, WrongIcon, iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import WritingPaper from "@/components/writing/WritingPaper";
import { playFrenchAudio, stopFrenchAudio } from "@/lib/audioSettings";
import { markDictation, nextWord } from "@/lib/dictation";
import { playSound } from "@/lib/sound-effects";
import { DICTATED, MOMENTS, RETOLD, STORY, VERDICTS } from "./story";
import s from "./page.module.css";

/* A sample, not the app: the dictation, and two ways to retell without writing. Nothing is saved. */

const wordsIn = (text: string) => markDictation(text, "").words;

/** Play and stop for one text, with its loading state. */
function useVoice() {
  const [state, setState] = useState<{ id: string; phase: "loading" | "playing" } | null>(null);
  const [error, setError] = useState("");
  const play = async (id: string, text: string, speed?: number) => {
    if (state?.id === id && state.phase === "playing") return stopFrenchAudio();
    setError("");
    setState({ id, phase: "loading" });
    const done = () => setState((now) => (now?.id === id ? null : now));
    try {
      await playFrenchAudio(text, { speed, source: { title: "Écoute", hideText: true }, onStart: () => setState({ id, phase: "playing" }), onStop: done, onEnded: done });
    } catch {
      setError("Le son n’est pas disponible. Réessayez.");
    } finally {
      done();
    }
  };
  const icon = (id: string, idle: ReactNode) =>
    state?.id !== id ? idle : state.phase === "loading" ? <LoadingIcon size={iconSize.md} className={s.turning} aria-hidden="true" /> : <StopIcon size={iconSize.md} aria-hidden="true" />;
  return { play, icon, error };
}

function Replay({ text, label }: { text: string; label: string }) {
  const voice = useVoice();
  return (
    <ControlButton variant="icon" size="inline" tooltip={label} aria-label={label} onClick={() => void voice.play("one", text)}>
      {voice.icon("one", <ListenIcon size={iconSize.sm} aria-hidden="true" />)}
    </ControlButton>
  );
}

function Dictation() {
  const [at, setAt] = useState(0);
  const [texts, setTexts] = useState<string[]>(DICTATED.map(() => ""));
  const [marked, setMarked] = useState<boolean[]>(DICTATED.map(() => false));
  const [listens, setListens] = useState(0);
  const [hint, setHint] = useState("");
  const voice = useVoice();
  const said = STORY[DICTATED[at]];
  const text = texts[at];
  const result = marked[at] ? markDictation(said, text) : null;
  const last = at === DICTATED.length - 1;
  const write = (value: string) => {
    setHint("");
    setTexts((all) => all.map((item, index) => (index === at ? value : item)));
  };
  const go = (next: number, fresh = false) => {
    stopFrenchAudio();
    setAt(next);
    setListens(0);
    setHint("");
    if (fresh) {
      setTexts(DICTATED.map(() => ""));
      setMarked(DICTATED.map(() => false));
    }
  };
  const again = () => {
    setMarked((all) => all.map((item, index) => (index === at ? false : item)));
    write("");
    setListens(0);
  };
  const correct = () => {
    stopFrenchAudio();
    setMarked((all) => all.map((item, index) => (index === at ? true : item)));
    const { spelling, missed } = markDictation(said, text);
    playSound(spelling + missed ? "wrong" : "right");
  };
  return (
    <DeckCard
      key={`${at}-${marked[at]}`}
      className={s.deck}
      head={
        <>
          <CardName icon="dictee" name="La dictée" how={result ? undefined : "Écoutez la phrase, puis écrivez-la. Réécoutez autant qu’il le faut."} />
          <StepDots done={at} total={DICTATED.length} label={`Phrase ${at + 1} sur ${DICTATED.length}`} />
        </>
      }
    >
      {!result ? (
        <>
          <div className={s.player}>
            <ControlGroup aria-label="Écouter la phrase">
              <ControlButton variant="icon" tooltip="Écouter" aria-label="Écouter la phrase" onClick={() => { setListens((n) => n + 1); void voice.play("full", said); }}>
                {voice.icon("full", <ListenIcon size={iconSize.md} aria-hidden="true" />)}
              </ControlButton>
              <ControlButton variant="icon" tooltip="Écouter lentement" aria-label="Écouter la phrase lentement" onClick={() => { setListens((n) => n + 1); void voice.play("slow", said, 0.7); }}>
                {voice.icon("slow", <SlowIcon size={iconSize.md} aria-hidden="true" />)}
              </ControlButton>
            </ControlGroup>
            <span className={t.meta} aria-live="polite">
              {voice.error || (listens ? `${listens} écoute${listens > 1 ? "s" : ""}` : "Commencez par écouter toute la phrase.")}
            </span>
          </div>
          <WritingPaper
            compact
            text={text}
            onText={write}
            label="Votre dictée"
            placeholder="Écrivez ce que vous entendez…"
            suggestedWords={wordsIn(said)}
            connectors={false}
            spellCheck={false}
            maxLength={600}
            tools={
              <ControlButton variant="icon" tooltip="Voir le mot suivant" aria-label="Voir le mot suivant" onClick={() => setHint(nextWord(said, text))}>
                <HintIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
            }
          />
          {hint && (
            <p className={`${t.body} motion-enter`} aria-live="polite">
              Mot suivant : <strong>{hint}</strong>
            </p>
          )}
          <div className={s.actions}>
            <ControlButton variant="primary" size="comfortable" icon={<ConfirmIcon size={iconSize.md} aria-hidden="true" />} disabled={!text.trim()} onClick={correct}>
              Corriger
            </ControlButton>
          </div>
        </>
      ) : (
        <>
          <ul className={s.figures}>
            <li data-state={result.missed ? "missed" : "right"}>
              <DictationIcon size={iconSize.md} aria-hidden="true" />
              <span><strong>{result.heard} sur {result.words}</strong> mots entendus</span>
            </li>
            <li data-state={result.spelling ? "spelling" : "right"}>
              {result.spelling ? <HintIcon size={iconSize.md} aria-hidden="true" /> : <CorrectIcon size={iconSize.md} aria-hidden="true" />}
              <span>{result.spelling ? <><strong>{result.spelling}</strong> entendu{result.spelling > 1 ? "s" : ""}, mais mal écrit{result.spelling > 1 ? "s" : ""}</> : "Orthographe sans faute"}</span>
            </li>
          </ul>
          <p className={s.marked}>
            {result.marks.map((mark, index) =>
              mark.kind === "same" ? (
                <French key={index} text={mark.text} context={said} />
              ) : (
                <span key={index} data-kind={mark.kind}>
                  {mark.typed && <del>{mark.typed}</del>}
                  {mark.typed && mark.text && " "}
                  {mark.text && <ins><French text={mark.text} context={said} /></ins>}
                </span>
              ),
            )}
          </p>
          {(result.missed > 0 || result.spelling > 0) && (
            <ul className={s.legend}>
              {result.spelling > 0 && <li data-kind="spelling"><ins>mot</ins> bien entendu, à réécrire</li>}
              {result.missed > 0 && <li data-kind="missed"><ins>mot</ins> pas entendu : réécoutez la phrase en le lisant</li>}
            </ul>
          )}
          <div className={s.actions}>
            <ControlGroup aria-label="Réécouter la phrase">
              <ControlButton variant="icon" tooltip="Réécouter" aria-label="Réécouter la phrase" onClick={() => void voice.play("full", said)}>
                {voice.icon("full", <ListenIcon size={iconSize.md} aria-hidden="true" />)}
              </ControlButton>
              <ControlButton variant="icon" tooltip="Réécouter lentement" aria-label="Réécouter la phrase lentement" onClick={() => void voice.play("slow", said, 0.7)}>
                {voice.icon("slow", <SlowIcon size={iconSize.md} aria-hidden="true" />)}
              </ControlButton>
              <ControlButton variant="icon" tooltip="Réécrire la phrase" aria-label="Réécrire la phrase" onClick={again}>
                <RestartIcon size={iconSize.md} aria-hidden="true" />
              </ControlButton>
            </ControlGroup>
            <ControlButton
              variant="primary"
              size="row"
              icon={last ? <RestartIcon size={iconSize.md} aria-hidden="true" /> : <NextIcon size={iconSize.md} aria-hidden="true" />}
              onClick={() => go(last ? 0 : at + 1, last)}
            >
              {last ? "Recommencer" : "Phrase suivante"}
            </ControlButton>
          </div>
        </>
      )}
    </DeckCard>
  );
}

/** Before either retelling: the recording, then no more sound until the correction. */
function ListenFirst({ icon, name, how, onReady }: { icon: string; name: string; how: string; onReady: () => void }) {
  const voice = useVoice();
  return (
    <DeckCard className={s.deck} head={<CardName icon={icon} name={name} how={how} />}>
      <div className={s.player}>
        <ControlButton variant="icon" size="hero" tooltip="Écouter l’histoire" aria-label="Écouter l’histoire" onClick={() => void voice.play("all", STORY.join(" "))}>
          {voice.icon("all", <ListenIcon size={iconSize.xl} aria-hidden="true" />)}
        </ControlButton>
        <span className={t.body}>{voice.error || "Écoutez jusqu’à pouvoir raconter l’histoire. Le son ne revient qu’à la correction."}</span>
      </div>
      <div className={s.actions}>
        <ControlButton variant="primary" size="comfortable" icon={<NextIcon size={iconSize.md} aria-hidden="true" />} onClick={() => { stopFrenchAudio(); onReady(); }}>
          Je peux raconter
        </ControlButton>
      </div>
    </DeckCard>
  );
}

function Compose() {
  const [ready, setReady] = useState(false);
  const [picks, setPicks] = useState<number[]>([]);
  const [picked, setPicked] = useState<number | null>(null);
  if (!ready) return <ListenFirst icon="phrase-grandit" name="Racontez l’histoire" how="Composez le récit, un moment après l’autre. La correction vient à la fin." onReady={() => setReady(true)} />;
  const told = (moment: number, choice: number) => MOMENTS[moment].order[choice].map((version, fact) => MOMENTS[moment].facts[fact].versions[version]).join(" ");
  const restart = () => { setPicks([]); setPicked(null); setReady(false); };
  if (picks.length === MOMENTS.length) {
    const right = picks.flatMap((choice, moment) => MOMENTS[moment].order[choice]).filter((version) => version === 0).length;
    return (
      <DeckCard className={s.deck} head={<CardName icon="phrase-grandit" name="Votre récit" how={`${right} faits justes sur ${MOMENTS.length * 2}`} />}>
        <ol className={s.review}>
          {MOMENTS.map((moment, index) => (
            <li key={moment.ask}>
              <div className={s.reviewHead}>
                <span className={t.label}>{moment.ask}</span>
                <Replay text={STORY[moment.proof]} label="Réécouter ce passage" />
              </div>
              <p className={s.told}>
                {MOMENTS[index].order[picks[index]].map((version, fact) => (
                  <span key={fact} data-state={version === 0 ? "right" : "wrong"}>
                    {version === 0 ? <CorrectIcon size={iconSize.sm} aria-label="Juste" /> : <WrongIcon size={iconSize.sm} aria-label="À corriger" />}
                    <span>
                      {version === 0 ? <French text={moment.facts[fact].versions[0]} /> : <><del>{moment.facts[fact].versions[1]}</del> <ins><French text={moment.facts[fact].versions[0]} /></ins></>}
                      {version !== 0 && <span className={s.why}><French text={moment.facts[fact].why} /></span>}
                    </span>
                  </span>
                ))}
              </p>
            </li>
          ))}
        </ol>
        <div className={s.actions}>
          <ControlButton variant="primary" size="comfortable" icon={<RestartIcon size={iconSize.md} aria-hidden="true" />} onClick={restart}>Recommencer</ControlButton>
        </div>
      </DeckCard>
    );
  }
  const moment = MOMENTS[picks.length];
  return (
    <DeckCard
      key={picks.length}
      deal={picks.length ? "forward" : undefined}
      className={s.deck}
      head={<><CardName icon="phrase-grandit" name="Racontez l’histoire" /><StepDots done={picks.length} total={MOMENTS.length} label={`Moment ${picks.length + 1} sur ${MOMENTS.length}`} /></>}
    >
      {picks.length > 0 && <p className={s.sofar}>{picks.map((choice, index) => told(index, choice)).join(" ")}</p>}
      <h2 className={t.panelTitle}>{moment.ask}</h2>
      <Rows label={moment.ask} options={moment.order.map((_, choice) => told(picks.length, choice))} picked={picked} onPick={setPicked} />
      <div className={s.actions}>
        <ControlButton variant="primary" size="comfortable" icon={<NextIcon size={iconSize.md} aria-hidden="true" />} disabled={picked === null} onClick={() => { setPicks([...picks, picked!]); setPicked(null); }}>
          {picks.length === MOMENTS.length - 1 ? "Voir la correction" : "Continuer le récit"}
        </ControlButton>
      </div>
    </DeckCard>
  );
}

function Judge() {
  const [ready, setReady] = useState(false);
  const [answers, setAnswers] = useState<Record<number, number>>({});
  const [done, setDone] = useState(false);
  if (!ready) return <ListenFirst icon="temoins" name="Karim raconte l’histoire" how="Karim va la répéter à sa façon. À vous de dire s’il l’a bien comprise." onReady={() => setReady(true)} />;
  const right = RETOLD.filter((item, index) => answers[index] === item.verdict).length;
  const restart = () => { setAnswers({}); setDone(false); setReady(false); };
  return (
    <DeckCard
      key={String(done)}
      className={s.deck}
      head={<CardName icon="temoins" name="Karim raconte l’histoire" how={done ? `${right} phrases bien jugées sur ${RETOLD.length}` : "Jugez chaque phrase. Il peut n’y avoir aucune erreur, ou plusieurs."} />}
    >
      <ol className={s.review}>
        {RETOLD.map((item, index) => {
          const ok = answers[index] === item.verdict;
          return (
            <li key={item.text}>
              <p className={s.sentence}><French text={item.text} /></p>
              {!done ? (
                <Tabs
                  label={`Phrase ${index + 1}`}
                  items={VERDICTS.map((label, id) => ({ id: String(id), label }))}
                  value={answers[index] === undefined ? "" : String(answers[index])}
                  onChange={(value) => setAnswers((all) => ({ ...all, [index]: Number(value) }))}
                />
              ) : (
                <p className={s.told}>
                  <span data-state={ok ? "right" : "wrong"}>
                    {ok ? <CorrectIcon size={iconSize.sm} aria-label="Juste" /> : <WrongIcon size={iconSize.sm} aria-label="À corriger" />}
                    <span>
                      {!ok && <><del>{VERDICTS[answers[index]]}</del> </>}
                      <ins>{VERDICTS[item.verdict]}</ins>
                      <span className={s.why}><French text={item.why} /></span>
                    </span>
                    {item.proof !== undefined && <Replay text={STORY[item.proof]} label="Réécouter ce passage" />}
                  </span>
                </p>
              )}
            </li>
          );
        })}
      </ol>
      <div className={s.actions}>
        {done ? (
          <ControlButton variant="primary" size="comfortable" icon={<RestartIcon size={iconSize.md} aria-hidden="true" />} onClick={restart}>Recommencer</ControlButton>
        ) : (
          <ControlButton variant="primary" size="comfortable" icon={<ConfirmIcon size={iconSize.md} aria-hidden="true" />} disabled={Object.keys(answers).length < RETOLD.length} onClick={() => setDone(true)}>Voir la correction</ControlButton>
        )}
      </div>
    </DeckCard>
  );
}

const SECTIONS = [
  { id: "dictee", label: "La dictée", icon: <DictationIcon size={iconSize.sm} aria-hidden="true" />, idea: "Deux phrases de l’écoute, à écrire. La correction sépare ce que vous n’avez pas entendu de ce que vous avez mal écrit.", render: () => <Dictation /> },
  { id: "composer", label: "A · Composer le récit", icon: <NextIcon size={iconSize.sm} aria-hidden="true" />, idea: "Quatre choix par moment, faits des deux mêmes faits croisés : chaque moitié revient deux fois, donc éliminer n’aide pas.", render: () => <Compose /> },
  { id: "juger", label: "B · Juger un récit", icon: <BySpeakerIcon size={iconSize.sm} aria-hidden="true" />, idea: "Quelqu’un raconte à sa façon. Le nombre d’erreurs n’est jamais annoncé, et une phrase logique peut n’avoir jamais été dite.", render: () => <Judge /> },
];

export default function ListeningSample() {
  const [section, setSection] = useState("dictee");
  const current = SECTIONS.find((item) => item.id === section)!;
  return (
    <div className={s.page}>
      <PageWash skill="listening" />
      <header className={s.top}>
        <SectionHeading as="span" icon={ListenIcon} tone="listening">Échantillon · pas l’application</SectionHeading>
        <h1 className={t.pageTitle}>Après une écoute</h1>
        <p className={t.body}>Une petite histoire, trois exercices à essayer. Rien n’est enregistré.</p>
      </header>
      <Tabs items={SECTIONS.map(({ id, label, icon }) => ({ id, label, icon }))} value={section} onChange={(next) => { stopFrenchAudio(); setSection(next); }} label="Exercice" />
      <p className={t.body}>{current.idea}</p>
      <Surface as="section" material="panel" padding="none" className={s.panel} aria-label={current.label} key={section}>
        {current.render()}
      </Surface>
    </div>
  );
}
