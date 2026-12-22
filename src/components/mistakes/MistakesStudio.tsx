// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState, type CSSProperties } from "react";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import { ErrorMessage, post } from "@/components/ui";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import DeckCard from "@/components/ui/DeckCard";
import PageWash from "@/components/ui/PageWash";
import { Spinner } from "@/components/ui/Progress";
import SearchField from "@/components/ui/SearchField";
import SkillMark from "@/components/ui/SkillMark";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import { BackIcon, ConfirmIcon, CorrectIcon, DisclosureIcon, FlagIcon, NextIcon, PlayIcon, PreviousIcon, RestartIcon, SourceIcon, TrainTaskIcon, WrongIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { comesBack, mistakeThemes, ROUND_SIZE, samePoint } from "@/lib/mistakes";
import { WINS_TO_BEAT } from "@/lib/revanche";
import type { Mistake, MistakeRoundView, MistakesOverview } from "@/lib/server/mistakes";
import type { RevancheSessionView } from "@/lib/server/revanche";
import { skillColors } from "@/lib/skill-appearance";
import { playSound } from "@/lib/sound-effects";
import { readyAIProvider } from "@/lib/use-ai-provider";
import ReviewRound, { Wins } from "./ReviewRound";
import s from "./Mistakes.module.css";

const MISTAKES = "/api/mistakes";
const TRAINING = "/api/revanche";
/** The cards lead: the colour stays in the background. */
const QUIET = { opacity: 0.4 };
/** The deck made of what a search found. */
const SEARCH = "search";
/** Two rows of decks; the rest opens on demand. */
const DECKS = 6;
const day = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString("fr-FR", { day: "numeric", month: "long" });
const many = (count: number, one: string, more = `${one}s`) => `${count} ${count > 1 ? more : one}`;
const plain = (text: string) => text.normalize("NFD").replace(/\p{M}/gu, "").toLocaleLowerCase("fr");

/** The sentence with the learner's answer struck out beside the right one, where it stood. */
function Told({ item }: { item: Mistake }) {
  const at = item.sentence && item.answer ? item.sentence.indexOf(item.answer) : -1;
  if (at >= 0 && item.answer.length < 60 && item.sentence.length > item.answer.length)
    return (
      <p className={s.sentence}>
        <French text={item.sentence.slice(0, at)} context={item.sentence} />
        {item.given && item.given.length < 60 && (
          <>
            <del className={s.given}>{item.given}</del>{" "}
          </>
        )}
        <ins className={s.right}>
          <French text={item.answer} context={item.sentence} />
        </ins>
        <French text={item.sentence.slice(at + item.answer.length)} context={item.sentence} />
      </p>
    );
  return (
    <>
      <p className={s.sentence}>
        <French text={item.ask} />
      </p>
      <ul className={s.pair}>
        {item.given && (
          <li className={s.given}>
            <WrongIcon size={iconSize.sm} aria-label="Votre réponse" />
            <span>
              <French text={item.given} />
            </span>
          </li>
        )}
        <li className={s.right}>
          <CorrectIcon size={iconSize.sm} aria-label="Il fallait" />
          <span>
            <French text={item.answer} />
          </span>
        </li>
      </ul>
    </>
  );
}

export default function MistakesStudio({ initial, theme: opened = "" }: { initial: MistakesOverview; /** A deck to open at once, from « Mes progrès ». */ theme?: string }) {
  const [overview, setOverview] = useState(initial);
  const [round, setRound] = useState<MistakeRoundView | null>(null);
  const [training, setTraining] = useState<RevancheSessionView | null>(null);
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  /** The open deck: a theme's id, or what was searched for. */
  const [deck, setDeck] = useState(opened);
  const [list, setList] = useState<"open" | "done">("open");
  const [at, setAt] = useState(0);
  const [deal, setDeal] = useState<"forward" | "back">();
  const [search, setSearch] = useState("");
  const [allDecks, setAllDecks] = useState(false);
  const top = useRef<HTMLDivElement>(null);
  const screen = round || training ? "round" : deck;
  const first = useRef(screen);
  useEffect(() => {
    if (first.current !== screen) top.current?.scrollIntoView({ block: "start" });
    first.current = screen;
  }, [screen]);

  const refresh = async () => {
    const response = await fetch(MISTAKES, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Impossible de lire vos erreurs.");
    setOverview(data);
  };
  const run = async (what: string, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(what);
    setError("");
    try {
      await work();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy("");
    }
  };
  const start = (ids?: string[]) => run("start", async () => setRound((await post<{ round: MistakeRoundView }>(MISTAKES, { action: "start", ids })).round));
  const mark = (id: string, status: "active" | "understood" | "unfair") => run(id, async () => setOverview(await post<MistakesOverview>(MISTAKES, { action: "mark", id, status })));
  const train = (id: string) =>
    run(`train:${id}`, async () => {
      const { provider } = await readyAIProvider();
      setTraining((await post<{ session: RevancheSessionView }>(TRAINING, { action: "start", provider, point: id })).session);
    });
  const leave = () => run("leave", async () => { await refresh(); setRound(null); setTraining(null); });

  if (round && !round.result)
    return (
      <div className={s.page} ref={top}>
        <PageWash style={QUIET} />
        <ErrorMessage message={error} report="Mes erreurs: révision" />
        <ReviewRound
          title="Révision du jour"
          items={round.items.map((item) => ({ ...item, note: `Erreur du ${day(item.dateKey)}` }))}
          progress={round.progress}
          finishing={busy === "finish"}
          onPlay={async (input) => {
            const next = (await post<{ round: MistakeRoundView }>(MISTAKES, { action: "play", id: round.id, ...input })).round;
            setRound(next);
            return next.progress;
          }}
          onFinish={() =>
            void run("finish", async () => {
              const next = (await post<{ round: MistakeRoundView }>(MISTAKES, { action: "finish", id: round.id })).round;
              playSound(next.result?.some((item) => item.beaten) ? "revanche" : "activity-done");
              setRound(next);
              await refresh();
            })
          }
          onLeave={() => void leave()}
          onUnfair={async (id) => {
            await post(MISTAKES, { action: "mark", id, status: "unfair" });
          }}
        />
      </div>
    );
  if (training && !training.result)
    return (
      <div className={s.page} ref={top}>
        <PageWash style={QUIET} />
        <ErrorMessage message={error} report="Mes erreurs: entraînement" />
        <ReviewRound
          title="Entraînement"
          items={training.steps.map((step) => {
            const about = training.points.find((one) => one.id === step.point);
            const known = overview.points.find((one) => one.id === step.point);
            return { id: step.id, skill: known?.skill ?? "grammar", title: about?.label ?? "Point faible", note: "Une phrase nouvelle", step };
          })}
          progress={training.progress}
          finishing={busy === "finish"}
          onPlay={async (input) => {
            const next = (await post<{ session: RevancheSessionView }>(TRAINING, { action: "play", id: training.id, ...input })).session;
            setTraining(next);
            return next.progress;
          }}
          onFinish={() =>
            void run("finish", async () => {
              const next = (await post<{ session: RevancheSessionView }>(TRAINING, { action: "finish", id: training.id })).session;
              playSound(next.result?.some((item) => item.beaten) ? "revanche" : "activity-done");
              setTraining(next);
              await refresh();
            })
          }
          onLeave={() => void leave()}
        />
      </div>
    );

  const result = round?.result ?? null;
  const lost = result?.filter((item) => !item.won) ?? [];
  const wanted = plain(search.trim());
  const themes = mistakeThemes(overview.mistakes, overview.points);
  const found = wanted ? overview.mistakes.filter((item) => plain([item.ask, item.sentence, item.given, item.answer, item.title, item.point].join(" ")).includes(wanted)) : [];
  const theme = deck === SEARCH ? { id: SEARCH, skill: found[0]?.skill ?? ("vocabulary" as const), label: `« ${search.trim()} »`, items: found, point: undefined } : themes.find((item) => item.id === deck);

  if (theme) {
    const open = theme.items.filter((item) => item.status === "active");
    const cleared = theme.items.filter((item) => item.status !== "active");
    const cards = list === "open" ? open : cleared;
    const position = Math.min(at, Math.max(0, cards.length - 1));
    const item = cards[position];
    // A grammar deck is one point; a word card trains its own word.
    const point = overview.points.find((one) => (theme.point ? one.id === theme.point : item && one.skill === item.skill && samePoint(one.label, item.point)));
    const preparing = !!point && busy === `train:${point.id}`;
    const review = open.filter((one) => one.playable).slice(0, ROUND_SIZE);
    const go = (next: number) => (setDeal(next > position ? "forward" : "back"), setAt(next));
    const leaveDeck = () => (setDeck(""), setAt(0), setList("open"), setDeal(undefined));
    return (
      <div className={s.page} ref={top} style={{ "--screen-tint": skillColors[item?.skill ?? theme.skill] } as CSSProperties} data-deck={theme.id}>
        <PageWash skill={theme.skill} style={QUIET} />
        <header className={s.deckTop}>
          <ControlButton variant="icon" size="row" tooltip="Tous les thèmes" onClick={leaveDeck}>
            <BackIcon size={iconSize.md} aria-hidden="true" />
          </ControlButton>
          <div className={s.deckTitle}>
            <h1>
              <French text={theme.label} />
            </h1>
            {theme.point && point?.rule && (
              <p>
                <French text={point.rule} />
              </p>
            )}
          </div>
          <Tabs
            label="Erreurs de ce thème"
            size="comfortable"
            value={list}
            onChange={(next) => (setList(next), setAt(0), setDeal(undefined))}
            items={[
              { id: "open", label: "À revoir", count: open.length },
              { id: "done", label: "Réussies", count: cleared.length },
            ]}
          />
        </header>
        <ErrorMessage message={error} report="Mes erreurs: thème" />
        {item ? (
          <DeckCard
            key={item.id}
            deal={deal}
            data-mistake={item.skill}
            head={
              <>
                <span className={s.source}>
                  <SkillMark skill={item.skill} size="sm" />
                  <span className={t.meta}>
                    {item.title} · {day(item.dateKey)}
                  </span>
                </span>
                <ControlGroup aria-label="Parcourir le paquet">
                  <ControlButton variant="icon" size="row" tooltip="Erreur précédente" disabled={!position} onClick={() => go(position - 1)}>
                    <PreviousIcon size={iconSize.md} aria-hidden="true" />
                  </ControlButton>
                  <span className={s.count}>
                    {position + 1} / {cards.length}
                  </span>
                  <ControlButton variant="icon" size="row" tooltip="Erreur suivante" disabled={position >= cards.length - 1} onClick={() => go(position + 1)}>
                    <NextIcon size={iconSize.md} aria-hidden="true" />
                  </ControlButton>
                </ControlGroup>
              </>
            }
          >
            <Told item={item} />
            <p className={s.why}>
              <French text={item.why} />
            </p>
            <div className={s.cardFoot}>
              <Wins count={item.status === "active" ? item.wins : WINS_TO_BEAT} />
              <span className={t.meta}>
                {item.status === "beaten" ? "Réussie pour de bon" : item.status === "understood" ? "Comprise" : item.playable ? (item.due ? "À revoir aujourd’hui" : `Revient ${comesBack(item.dueKey, overview.today)}`) : "À relire dans l’activité"}
                {item.misses > 1 ? ` · manquée ${item.misses} fois` : ""}
              </span>
              <span className={s.tools}>
                {item.link && (
                  <ControlLink variant="icon" size="row" href={item.link} tooltip="Voir l’activité">
                    <SourceIcon size={iconSize.md} aria-hidden="true" />
                  </ControlLink>
                )}
                {item.status === "active" ? (
                  <>
                    <ControlButton variant="icon" size="row" tooltip="Question injuste : la retirer" disabled={!!busy} onClick={() => void mark(item.id, "unfair")}>
                      <FlagIcon size={iconSize.md} aria-hidden="true" />
                    </ControlButton>
                    <ControlButton variant="icon" size="row" tooltip="Je l’ai compris" disabled={!!busy} onClick={() => void mark(item.id, "understood")}>
                      <ConfirmIcon size={iconSize.md} aria-hidden="true" />
                    </ControlButton>
                  </>
                ) : (
                  <ControlButton variant="icon" size="row" tooltip="Remettre à revoir" disabled={!!busy} onClick={() => void mark(item.id, "active")}>
                    <RestartIcon size={iconSize.md} aria-hidden="true" />
                  </ControlButton>
                )}
              </span>
            </div>
          </DeckCard>
        ) : (
          <p className={s.empty}>
            <French text={deck === SEARCH && !found.length ? "Aucune erreur ne contient ce mot." : list === "done" ? "Les erreurs réussies trois jours différents arriveront ici." : "Tout est réussi dans ce thème."} />
          </p>
        )}
        <div className={s.deckActions}>
          {review.length > 0 && (
            <ControlButton variant="primary" size="comfortable" disabled={!!busy} icon={busy === "start" ? <Spinner /> : <PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void start(review.map((one) => one.id))}>
              {review.length === 1 ? "Revoir cette erreur" : `Revoir ${review.length} erreurs`}
            </ControlButton>
          )}
          {point && (
            <ControlButton size="comfortable" disabled={!!busy} icon={preparing ? <Spinner /> : <TrainTaskIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void train(point.id)}>
              {preparing ? "Préparation…" : point.ready ? "Continuer l’entraînement" : theme.point ? "M’entraîner avec de nouvelles phrases" : `M’entraîner : ${point.label}`}
            </ControlButton>
          )}
          {preparing && !point?.ready && (
            <p className={t.meta} role="status">
              Trois phrases nouvelles s’écrivent. Comptez une à trois minutes.
            </p>
          )}
        </div>
      </div>
    );
  }

  const waiting = overview.round ? "Votre révision est commencée" : overview.due ? `${Math.min(overview.due, ROUND_SIZE)} à revoir aujourd’hui` : overview.next ? "Rien à revoir aujourd’hui" : "Aucune erreur pour le moment";
  const explain = overview.round
    ? "Vos réponses sont gardées. Continuez où vous étiez."
    : overview.due
      ? `Environ ${Math.max(1, Math.min(overview.due, ROUND_SIZE))} minutes, avec vos vraies questions.`
      : overview.next
        ? `La prochaine revient ${comesBack(overview.nextKey!, overview.today)}. Vous pouvez prendre de l’avance.`
        : "Quand vous vous trompez dans une activité, la question arrive ici toute seule.";
  const decks = allDecks ? themes : themes.slice(0, DECKS);
  return (
    <div className={s.page} ref={top}>
      <PageWash style={QUIET} />
      <header className={s.top}>
        <h1 className={t.pageTitle}>
          <French text="Mes erreurs" />
        </h1>
        {overview.mistakes.length > 0 && (
          <form
            className={s.search}
            role="search"
            onSubmit={(event) => {
              event.preventDefault();
              if (wanted) setDeck(SEARCH);
            }}
          >
            <SearchField label="Chercher dans mes erreurs" placeholder="Chercher un mot…" value={search} onChange={(event) => setSearch(event.target.value)}>
              {wanted && (
                <SurfaceButton type="submit" className={s.found}>
                  {found.length ? many(found.length, "erreur") : "Aucune"}
                </SurfaceButton>
              )}
            </SearchField>
          </form>
        )}
      </header>
      <ErrorMessage message={error} report="Mes erreurs" />

      <section className={`${s.today} ${result || training?.result ? "motion-enter" : ""}`} aria-label={result || training?.result ? "Résultat" : "Aujourd’hui"}>
        {result ? (
          <>
            <h2>
              {result.length - lost.length} sur {result.length} {result.length - lost.length > 1 ? "réussies" : "réussie"}
            </h2>
            <ul className={s.outcome}>
              {result.map((item) => (
                <li key={item.id}>
                  <SkillMark skill={item.skill} size="sm" />
                  <span className={s.outcomeName}>
                    <French text={item.label} />
                  </span>
                  <Wins count={item.beaten ? WINS_TO_BEAT : item.wins} />
                  <span className={t.meta}>{item.beaten ? "Réussie pour de bon" : `Revient ${comesBack(item.dueKey, overview.today)}`}</span>
                </li>
              ))}
            </ul>
            <div className={s.actions}>
              {lost.length > 0 && (
                <ControlButton variant="primary" size="comfortable" disabled={!!busy} icon={<RestartIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void start(lost.map((item) => item.id))}>
                  {lost.length === 1 ? "Reprendre mon erreur" : `Reprendre mes ${lost.length} erreurs`}
                </ControlButton>
              )}
              {overview.due > 0 && (
                <ControlButton variant={lost.length ? "secondary" : "primary"} size="comfortable" disabled={!!busy} icon={<PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void start()}>
                  Encore {Math.min(overview.due, ROUND_SIZE)}
                </ControlButton>
              )}
              <ControlButton variant="quiet" size="comfortable" icon={<ConfirmIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setRound(null)}>
                Terminer
              </ControlButton>
            </div>
          </>
        ) : training?.result ? (
          <>
            <h2>{training.result.every((item) => item.won) ? "Point réussi aujourd’hui" : "À retravailler demain"}</h2>
            <ul className={s.outcome}>
              {training.result.map((item) => (
                <li key={item.id}>
                  <span className={s.outcomeName}>
                    <French text={item.label} />
                  </span>
                  <Wins count={item.beaten ? WINS_TO_BEAT : item.wins} />
                  <span className={t.meta}>
                    {item.right} sur {item.total}
                  </span>
                </li>
              ))}
            </ul>
            <div className={s.actions}>
              <ControlButton variant="primary" size="comfortable" icon={<ConfirmIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setTraining(null)}>
                Terminer
              </ControlButton>
            </div>
          </>
        ) : (
          <div className={s.todayRow}>
            <span className={s.todayMark} aria-hidden="true">
              <TrainTaskIcon size={iconSize.xl} />
            </span>
            <div className={s.todayText}>
              <h2>
                <French text={waiting} />
              </h2>
              <p>
                <French text={explain} />
              </p>
            </div>
            {(overview.next > 0 || overview.round) && (
              <ControlButton variant={overview.due || overview.round ? "primary" : "secondary"} size="comfortable" disabled={!!busy} icon={busy === "start" ? <Spinner /> : <PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void start()}>
                {overview.round ? "Continuer" : overview.due ? "Commencer" : "Prendre de l’avance"}
              </ControlButton>
            )}
          </div>
        )}
      </section>

      {themes.length > 0 && (
        <section className={s.part} aria-label="Par thème">
          <div className={s.partHead}>
            <h2 className={t.panelTitle}>
              <French text="Par thème" />
            </h2>
            {themes.length > DECKS && (
              <ControlButton variant="quiet" size="comfortable" aria-expanded={allDecks} icon={<DisclosureIcon size={iconSize.md} aria-hidden="true" />} onClick={() => setAllDecks(!allDecks)}>
                {allDecks ? "Voir moins" : `Voir les ${themes.length} thèmes`}
              </ControlButton>
            )}
          </div>
          <ul className={s.decks}>
            {decks.map((item) => {
              const cleared = item.items.filter((one) => one.status !== "active").length;
              const due = item.items.filter((one) => one.due).length;
              return (
                <li key={item.id} style={{ "--screen-tint": skillColors[item.skill] } as CSSProperties}>
                  <SurfaceButton className={s.deck} aria-label={`${item.label} : ${many(item.items.length - cleared, "erreur")} à revoir`} onClick={() => (setDeck(item.id), setAt(0), setList(cleared === item.items.length ? "done" : "open"), setDeal(undefined))} data-theme-deck={item.id}>
                    <span className={s.deckHead}>
                      <SkillMark skill={item.skill} size="md" />
                      <span className={s.deckNumber}>{item.items.length - cleared}</span>
                    </span>
                    <span className={s.deckName}>{item.label}</span>
                    <span className={s.deckFoot}>
                      <span className={s.bar} aria-hidden="true">
                        <span style={{ width: `${(cleared / item.items.length) * 100}%` }} />
                      </span>
                      <span>{cleared ? `${many(cleared, "réussie")}` : due ? "À revoir" : "En cours"}</span>
                    </span>
                  </SurfaceButton>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </div>
  );
}
