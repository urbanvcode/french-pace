// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import Chip from "@/components/ui/Chip";
import { ControlLink } from "@/components/ui/ControlButton";
import QuotedText from "@/components/ui/QuotedText";
import SearchField from "@/components/ui/SearchField";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { searchHelp } from "./help-search";
import { ConnectionIcon, CreditsIcon, DataIcon, DownloadIcon, ExamIcon, GoIcon, HomeIcon, LaterIcon, LicenceIcon, PlannerIcon, RescueIcon, SourceAudioIcon, StageIcon, WordIcon, iconSize } from "@/components/ui/icons";
import { firstSteps, helpPage } from "@/lib/help-content";
import { guideBySlug, guides, type Guide } from "@/lib/help-guides";
import { glossary, shortcuts, topics, troubleshooting } from "@/lib/help-reference";
import { Asked, toneOf, type Props, type Answer } from "./families";
import { SoundIcon } from "@/components/ui/SoundIcon";
import SceneFit from "./SceneFit";
import s from "./Help.module.css";

const STEP_ICONS = [ConnectionIcon, PlannerIcon, HomeIcon];
const TOPIC_ICONS = [StageIcon, CreditsIcon, LaterIcon, PlannerIcon, WordIcon, SourceAudioIcon, ExamIcon, DataIcon, DownloadIcon, LicenceIcon];
/* Every answer the search can find, by its address. */
export const ANSWERS: (Answer & { href: string })[] = [
  ...topics.flatMap((topic) => topic.questions.map((item) => ({ ...item, href: `/aide/questions#${item.id}` }))),
  ...troubleshooting.map((fix) => ({ id: fix.id, q: fix.symptom, steps: fix.steps, href: `/aide/depannage#${fix.id}` })),
];
const FIXES = ANSWERS.filter((item) => item.href.includes("depannage"));
const plain = (text: string) => text.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase();

/** A guide as a small film: its scene plays when the card arrives, and again when it is pointed at. */
export function Poster({ guide, lang }: { guide: Guide; lang: Props["lang"] }) {
  const [take, setTake] = useState(0);
  return (
    <li className={s.poster} style={toneOf(guide.tone)} onPointerEnter={() => setTake(take + 1)}>
      <SceneFit guide={guide} lang={lang} take={take} />
      <SurfaceButton href={`/aide/${guide.slug}`}>
        <b>{guide.name[lang]}</b>
        <small>
          <QuotedText text={guide.line[lang]} />
        </small>
      </SurfaceButton>
    </li>
  );
}

export function Results({ query, lang }: { query: string; lang: Props["lang"] }) {
  const hits = searchHelp(query, lang);
  const said = (guide: Guide) => plain(JSON.stringify([guide.name[lang], guide.line[lang], guide.what[lang], guide.steps.map((step) => step[lang])])).split(plain(query.trim())).length;
  const found = hits.map((hit) => ({ hit, guide: guideBySlug(hit.href.slice(6)), answer: ANSWERS.find((item) => item.href === hit.href) }));
  const exact = found.find((item) => item.answer && plain(item.answer.q[lang]) === plain(query))?.answer;
  const guide = exact ? undefined : found.map((item) => item.guide).filter((item): item is Guide => !!item).sort((a, b) => said(b) - said(a))[0];
  const others = found.map((item) => item.answer).filter((item): item is (typeof ANSWERS)[number] => !!item && item !== exact).slice(0, 6);
  // The question itself was picked: the guides that talk of the same things, under its answer.
  const about = plain(query).split(/[^a-z]+/).filter((word) => word.length > 3);
  const talks = (item: Guide) => about.filter((word) => plain(JSON.stringify([item.name[lang], item.line[lang], item.steps.map((step) => step[lang])])).includes(word)).length;
  const near = exact ? guides.toSorted((a, b) => talks(b) - talks(a)).filter((item) => talks(item) > 0).slice(0, 3) : found.map((item) => item.guide).filter((item): item is Guide => !!item && item !== guide).slice(0, 3);
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  if (!hits.length) return <p className={s.nothing}>{x("Rien trouvé. Essayez un autre mot, ou demandez au tuteur.", "Nothing found. Try another word, or ask the tutor.")}</p>;
  return (
    <div className={s.answers} data-help-results>
      {exact && (
        <p className={s.said}>
          <QuotedText text={exact.a?.[lang] ?? exact.steps?.map((step) => step[lang]).join(" ") ?? ""} />
        </p>
      )}
      {guide && (
        <div className={s.best} style={toneOf(guide.tone)}>
          <SceneFit guide={guide} lang={lang} />
          <div>
            <h2>{guide.name[lang]}</h2>
            <p>
              <QuotedText text={guide.what[lang]} />
            </p>
            <ControlLink href={`/aide/${guide.slug}`} variant="primary" size="row" icon={<GoIcon size={iconSize.md} aria-hidden="true" />}>
              {x("Voir comment faire", "See how")}
            </ControlLink>
          </div>
        </div>
      )}
      {others.length > 0 && <Asked items={others} lang={lang} />}
      {near.length > 0 && (
        <ul className={s.wall}>
          {near.map((item) => (
            <Poster key={item.slug} guide={item} lang={lang} />
          ))}
        </ul>
      )}
    </div>
  );
}

/** The film, played where it stands. */
export function Film({ lang, onPlay, onSeen }: { lang: Props["lang"]; onPlay?: () => void; onSeen?: () => void }) {
  const [playing, setPlaying] = useState(false);
  const film = useRef<HTMLVideoElement>(null);
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  return (
    <div className={`${s.card} ${s.film}`}>
              <div className={s.screen}>
                <video ref={film} src="/api/help/film" poster="/api/help/film?poster" preload="none" controls={playing} onEnded={onSeen} aria-label={helpPage.film.label[lang]} data-help-film />
                {!playing && (
                  <SurfaceButton
                    aria-label={x("Lancer le film", "Play the film")}
                    onClick={() => {
                      setPlaying(true);
                      onPlay?.();
                      void film.current?.play();
                    }}
                  >
                    <span>
                      <SoundIcon shape="play" size={iconSize.xl} />
                    </span>
                  </SurfaceButton>
                )}
              </div>
              <h2>{helpPage.film.title[lang]}</h2>
              <p>{helpPage.film.line[lang]}</p>
            </div>
  );
}

export function FirstSteps({ lang }: { lang: Props["lang"] }) {
  return (
    <ol className={`${s.card} ${s.first}`}>
              {firstSteps.map((step, index) => {
                const Icon = STEP_ICONS[index];
                return (
                  <li key={step.href}>
                    <SurfaceButton href={step.href}>
                      <i>
                        <Icon size={iconSize.xl} aria-hidden="true" />
                      </i>
                      <b>{step.title[lang]}</b>
                      <small>{step.text[lang]}</small>
                    </SurfaceButton>
                  </li>
                );
              })}
            </ol>
  );
}

/** Every question and every fix, by subject. */
export function Questions({ lang, fixing = false }: { lang: Props["lang"]; /** Opens on the problems. */ fixing?: boolean }) {
  const [topic, setTopic] = useState(fixing ? "fix" : "start");
  const [open, setOpen] = useState<string>();
  // A link to one question (#id) shows its subject, opens it and brings it into view.
  useEffect(() => {
    const go = () => {
      const id = decodeURIComponent(window.location.hash.slice(1));
      if (!id) return;
      const home = topics.find((item) => item.questions.some((question) => question.id === id))?.id ?? (FIXES.some((fix) => fix.id === id) ? "fix" : null);
      if (!home) return;
      setTopic(home);
      setOpen(id);
      requestAnimationFrame(() => requestAnimationFrame(() => document.getElementById(id)?.scrollIntoView({ block: "center" })));
    };
    go();
    window.addEventListener("hashchange", go);
    return () => window.removeEventListener("hashchange", go);
  }, []);
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  return (
    <section className={`${s.card} ${s.questions}`}>
            <div>
              <h2>{x("Vos questions", "Your questions")}</h2>
              <ul>
                {[...topics.map((item, index) => ({ id: item.id, name: item.name[lang], Icon: TOPIC_ICONS[index] ?? StageIcon })), { id: "fix", name: x("Quelque chose ne va pas", "Something is wrong"), Icon: RescueIcon }].map(({ id, name, Icon }) => (
                  <li key={id}>
                    <SurfaceButton aria-pressed={topic === id} onClick={() => setTopic(id)}>
                      <Icon size={iconSize.md} aria-hidden="true" />
                      {name}
                    </SurfaceButton>
                  </li>
                ))}
              </ul>
            </div>
            <Asked key={topic} items={topic === "fix" ? FIXES : topics.find((item) => item.id === topic)!.questions} lang={lang} open={open} />
          </section>
  );
}

export function Words({ lang }: { lang: Props["lang"] }) {
  const [term, setTerm] = useState(0);
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  return (
    <section className={s.pair}>
            <div className={`${s.card} ${s.terms}`}>
              <h2>{x("Les mots de l’application", "The app’s own words")}</h2>
              <div className={s.term} key={term}>
                <b>{glossary[term].term}</b>
                <p>
                  <QuotedText text={glossary[term].def[lang]} />
                </p>
              </div>
              <div className={s.chips}>
                {glossary.map((item, index) => (
                  <Chip key={item.term} selected={index === term} onClick={() => setTerm(index)}>
                    {item.term}
                  </Chip>
                ))}
              </div>
            </div>
            <div className={`${s.card} ${s.keys}`}>
              <h2>{x("Au clavier", "On the keyboard")}</h2>
              <dl>
                {shortcuts.map((item) => (
                  <div key={item.keys}>
                    <dt>
                      {item.keys.split(/ \+ |, | \/ | (?=→)/).map((key, at) => (
                        <kbd key={at}>{key}</kbd>
                      ))}
                    </dt>
                    <dd>
                      <QuotedText text={item.what[lang]} />
                    </dd>
                  </div>
                ))}
              </dl>
            </div>
          </section>
  );
}
