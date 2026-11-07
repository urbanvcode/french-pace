"use client";

import { useEffect, useRef, useState, type CSSProperties, type HTMLAttributes } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import {
  AddIcon,
  ChartIcon,
  CorrectIcon,
  GoIcon,
  ListenIcon,
  MoreIcon,
  PlanIcon,
  PlayIcon,
  RestartIcon,
  RevisionIcon,
  TodayIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import SkillMark from "@/components/ui/SkillMark";
import Surface from "@/components/ui/Surface";
import { skills } from "@/lib/skill-appearance";
import { dayFor, formatDuration, type Activity, type Day, type SampleState, type SurfaceKind } from "./data";
import s from "./clean.module.css";

const order = (index: number) => ({ "--motion-order": index }) as CSSProperties;

function WordOfTheDay({ word }: { word: NonNullable<Day["word"]> }) {
  const [speaking, setSpeaking] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => void (timer.current && clearTimeout(timer.current)), []);
  return (
    <>
      <div className={s.wordLine} data-speaking={speaking || undefined}>
        <h2 aria-label={word.french} style={{ "--letters": word.french.length } as CSSProperties}>
          {[...word.french].map((letter, index) => (
            <span key={index} aria-hidden="true" className={s.letter} style={order(index)}>
              <span className={s.letterInk}>{letter === " " ? " " : letter}</span>
            </span>
          ))}
        </h2>
        <ControlButton
          variant="icon"
          tooltip="Écouter"
          aria-label={`Écouter : ${word.french}`}
          onClick={() => {
            if (speaking) return;
            setSpeaking(true);
            timer.current = setTimeout(() => setSpeaking(false), 1900);
          }}
        >
          <ListenIcon size={iconSize.lg} />
        </ControlButton>
      </div>
      <p className={s.wordMeta}>
        {word.partOfSpeech} · {word.level} · {word.english}
      </p>
      <p className={s.definition}>{word.definition}</p>
      <p className={s.example}>
        {word.example}
        <small>{word.exampleEnglish}</small>
      </p>
      <div className={s.wordActions}>
        <ControlButton size="comfortable" icon={<WordIcon size={iconSize.md} />}>
          Ouvrir la fiche
        </ControlButton>
      </div>
      <p className={s.others}>
        Et aussi :{" "}
        {word.others.map((other, index) => (
          <span key={other}>
            <a href="#">{other}</a>
            {index < word.others.length - 1 ? " · " : ""}
          </span>
        ))}
      </p>
    </>
  );
}

function Row({
  item,
  next,
  onToggle,
}: {
  item: Activity;
  next: boolean;
  onToggle: () => void;
}) {
  return (
    <li className={s.row} data-done={item.checked || undefined} data-next={next || undefined}>
      <ControlButton
        variant="icon"
        className={s.tick}
        tooltip={item.checked ? "Rouvrir" : "Terminer"}
        aria-label={`${item.checked ? "Rouvrir" : "Terminer"} : ${item.title}`}
        aria-pressed={item.checked}
        onClick={onToggle}
      >
        <CorrectIcon size={iconSize.md} className={item.checked ? "motion-mark" : ""} />
      </ControlButton>
      <div className={s.rowBody}>
        <a href="#" className={s.rowTitle}>
          {item.title}
        </a>
        <div className={s.rowMore}>
          <div className={s.rowMoreInner}>
            <span className={s.rowMeta}>
              <SkillMark skill={item.skill} size="sm" title={skills[item.skill].label} />
              {item.meta} · {formatDuration(item.minutes)}
            </span>
            <ControlButton variant="primary" size="row" icon={<PlayIcon size={iconSize.md} />}>
              Commencer
            </ControlButton>
          </div>
        </div>
      </div>
      {!next && (
        <span className={s.rowTime}>
          <SkillMark skill={item.skill} size="sm" title={skills[item.skill].label} />
          {formatDuration(item.minutes)}
        </span>
      )}
    </li>
  );
}

/** One thing on its own surface: a white card, or clear glass over a soft wash of colour. */
function Block({
  kind,
  className = "",
  ...props
}: HTMLAttributes<HTMLElement> & { kind: SurfaceKind }) {
  return (
    <Surface
      as="section"
      material={kind === "verre" ? "frost" : "surface"}
      padding="none"
      className={`${s.block} ${kind === "verre" ? s.clear : ""} ${className}`}
      {...props}
    />
  );
}

/**
 * The home page, cleaned down to what matters: the word of the day and the day's schedule lead, on
 * their own surfaces, side by side. Everything else is smaller and sits below them.
 */
export default function CleanHome({ state, surface }: { state: SampleState; surface: SurfaceKind }) {
  const day = dayFor(state);
  const [items, setItems] = useState(day.plan);
  const done = items.filter((item) => item.checked).length;
  const next = items.find((item) => !item.checked) ?? null;
  const left = items.filter((item) => !item.checked).reduce((sum, item) => sum + item.minutes, 0);
  const toggle = (id: string) =>
    setItems((current) =>
      current.map((item) => (item.id === id ? { ...item, checked: !item.checked } : item)),
    );
  const nudges = day.due > 0 || !!day.resume;

  return (
    <div className={s.home} data-clean-home data-surface={surface}>
      {surface === "verre" && (
        <div className={s.wash} aria-hidden="true">
          <i />
          <i />
          <i />
        </div>
      )}
      <header className={`${s.top} motion-fade-in`}>
        <div>
          <h1>Bonjour.</h1>
          <span>{day.date}</span>
        </div>
        <ControlButton variant="primary" size="comfortable" icon={<AddIcon size={iconSize.lg} />}>
          Créer
        </ControlButton>
      </header>

      <div className={s.lead}>
        <Block kind={surface} className={`${s.word} motion-enter`} aria-label="Le mot du jour">
          <span className={s.kicker}>Le mot du jour</span>
          {day.word ? (
            <WordOfTheDay word={day.word} />
          ) : (
            <div className={s.empty}>
              <p>Une nouvelle découverte chaque jour, parmi vos mots enregistrés.</p>
              <ControlLink href="/vocabulary" size="comfortable" icon={<AddIcon size={iconSize.md} />}>
                Ajouter des mots
              </ControlLink>
            </div>
          )}
        </Block>

        <Block
          kind={surface}
          className={`${s.schedule} motion-enter`}
          style={order(4)}
          aria-label="Programme du jour"
        >
          <div className={s.scheduleHead}>
            <span className={s.kicker}>Aujourd’hui</span>
            {items.length > 0 && (
              <span className={s.count}>
                {done}/{items.length}
              </span>
            )}
          </div>
          {items.length > 0 ? (
            <>
              <div
                className={s.track}
                role="progressbar"
                aria-label="Progression du programme du jour"
                aria-valuemin={0}
                aria-valuemax={items.length}
                aria-valuenow={done}
              >
                <span style={{ transform: `scaleX(${done / items.length})` }} />
              </div>
              <ul className={s.rows}>
                {items.map((item) => (
                  <Row key={item.id} item={item} next={next?.id === item.id} onToggle={() => toggle(item.id)} />
                ))}
              </ul>
              <div className={s.scheduleFoot}>
                <span>{next ? `Encore ${formatDuration(left)}` : "Programme terminé. Bravo."}</span>
                <ControlLink href="/schedule" variant="quiet" size="row" icon={<TodayIcon size={iconSize.md} />}>
                  Voir le planning
                </ControlLink>
              </div>
            </>
          ) : (
            <div className={s.empty}>
              <p>Rien de prévu pour aujourd’hui.</p>
              <ControlLink href="/schedule" size="comfortable" icon={<PlanIcon size={iconSize.md} />}>
                Créer mon programme
              </ControlLink>
            </div>
          )}
        </Block>
      </div>

      <div className={`${s.lower} motion-enter`} data-solo={!nudges || undefined} style={order(8)}>
        <Block kind={surface} aria-label="À la une">
          <div className={s.quietHead}>
            <span className={s.kicker}>À la une</span>
            <ControlLink href="/easy-news" variant="quiet" size="row" icon={<GoIcon size={iconSize.md} />}>
              Tout voir
            </ControlLink>
          </div>
          {day.news.length > 0 ? (
            <ul className={s.headlines}>
              {day.news.map((story) => (
                <li key={story.id}>
                  <a href="#">{story.title}</a>
                  <small>{story.source}</small>
                </li>
              ))}
            </ul>
          ) : (
            <p className={s.note}>Les titres du jour ne sont pas encore arrivés.</p>
          )}
        </Block>

        {nudges && (
          <div className={s.side}>
            {day.due > 0 && (
              <Block kind={surface} className={s.nudge} aria-label="Mots à revoir">
                <p>
                  <strong>{day.due}</strong> mots à revoir
                </p>
                <ControlButton size="row" icon={<RevisionIcon size={iconSize.md} />}>
                  Réviser
                </ControlButton>
              </Block>
            )}
            {day.resume && (
              <Block kind={surface} className={s.nudge} aria-label="Là où vous en étiez">
                <p>
                  {day.resume.title}
                  <small>{day.resume.detail}</small>
                </p>
                <ControlButton size="row" icon={<RestartIcon size={iconSize.md} />}>
                  Reprendre
                </ControlButton>
              </Block>
            )}
          </div>
        )}
      </div>

      <Block kind={surface} className={`${s.foldBlock} motion-enter`} style={order(10)} aria-label="Mes progrès">
        <details className={s.fold}>
          <summary>
            <MoreIcon size={iconSize.md} />
            <span className={s.kicker}>Mes progrès</span>
            <small>{day.completed} séances terminées</small>
          </summary>
          <div className={s.foldBody}>
            <ul className={s.totals}>
              {day.totals.map((total) => (
                <li key={total.id}>
                  <strong>{total.count}</strong> {total.label}
                </li>
              ))}
            </ul>
            {day.recent.length > 0 ? (
              <ul className={s.recent}>
                {day.recent.map((entry) => (
                  <li key={entry.id}>
                    <a href="#">{entry.title}</a>
                    <small>
                      {entry.label} · {entry.date}
                    </small>
                  </li>
                ))}
              </ul>
            ) : (
              <p className={s.note}>Vos séances enregistrées apparaîtront ici.</p>
            )}
            <ControlLink href="/progress" variant="quiet" size="row" icon={<ChartIcon size={iconSize.md} />}>
              Tout voir
            </ControlLink>
          </div>
        </details>
      </Block>

      <nav className={s.ways} aria-label="Aller à">
        <a href="/vocabulary">Vocabulaire</a>
        <a href="/grammar">Grammaire</a>
        <a href="/text-analysis?mode=writing">Écriture libre</a>
        <a href="/daily-french">Daily French</a>
      </nav>
    </div>
  );
}
