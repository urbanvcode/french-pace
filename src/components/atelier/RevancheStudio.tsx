// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { playSound } from "@/lib/sound-effects";

import { useState } from "react";
import PageWash from "@/components/ui/PageWash";
import { ErrorMessage, post } from "@/components/ui";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { French } from "@/components/quiz-system/ChoiceQuestion";
import Badge from "@/components/ui/Badge";
import ControlButton from "@/components/ui/ControlButton";
import { ProgressBar, Spinner } from "@/components/ui/Progress";
import Surface from "@/components/ui/Surface";
import { AiIcon, BackIcon, CorrectIcon, DismissIcon, HistoryIcon, PlayIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { stepDone } from "@/lib/atelier/engine";
import { WINS_TO_BEAT } from "@/lib/revanche";
import type { RevancheOverview, RevancheSessionView } from "@/lib/server/revanche";
import { readyAIProvider } from "@/lib/use-ai-provider";
import { Fold } from "./CardParts";
import AtelierStepView, { soundAnswer, type PlayInput } from "./AtelierStepView";
import s from "./Atelier.module.css";

const endpoint = "/api/revanche";
const day = (key: string) => new Date(`${key}T12:00:00`).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long" });

function Wins({ count }: { count: number }) {
  return (
    <span className={s.wins} role="img" aria-label={`${count} victoire${count > 1 ? "s" : ""} sur ${WINS_TO_BEAT}`}>
      {Array.from({ length: WINS_TO_BEAT }, (_, index) => (
        <span key={index} className={s.win} data-won={index < count} />
      ))}
    </span>
  );
}

/** What was answered, then what was right: a mistake is recognised faster than the name of its rule. */
function Mistake({ point }: { point: RevancheOverview["points"][number] }) {
  if (!point.mistake) return <span className={s.pointName}><French text={point.label} /></span>;
  return (
    <>
      <span>
        <span className={t.meta}><French text="Votre réponse" /></span>
        <span className={s.given}>{point.mistake.given}</span>
      </span>
      <span>
        <span className={t.meta}><French text="Il fallait" /></span>
        <span className={s.pointName}>{point.mistake.answer}</span>
      </span>
    </>
  );
}

/** Weak points come back here, outside the calendar, until each is beaten on three different days. */
export default function RevancheStudio({ initial }: { initial: RevancheOverview }) {
  const [overview, setOverview] = useState(initial);
  const [session, setSession] = useState<RevancheSessionView | null>(null);
  const [busy, setBusy] = useState<"" | "start" | "seed" | "finish">("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const { confirm, confirmDialog } = useConfirmDialog();
  const refresh = async () => {
    const response = await fetch(endpoint, { cache: "no-store" });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error || "Impossible de lire La Revanche.");
    setOverview(data);
  };
  const run = async (what: typeof busy, work: () => Promise<void>) => {
    if (busy) return;
    setBusy(what);
    setError("");
    setNotice("");
    try {
      await work();
    } catch (cause) {
      setError((cause as Error).message);
    } finally {
      setBusy("");
    }
  };
  const start = () =>
    run("start", async () => {
      if (overview.session) return setSession(overview.session);
      const { provider } = await readyAIProvider();
      setSession((await post<{ session: RevancheSessionView }>(endpoint, { action: "start", provider })).session);
    });
  const seed = () =>
    run("seed", async () => {
      const { provider } = await readyAIProvider();
      const result = await post<{ added: number; read: number }>(endpoint, { action: "seed", provider });
      await refresh();
      setNotice(
        result.added
          ? `${result.added} erreur${result.added > 1 ? "s" : ""} trouvée${result.added > 1 ? "s" : ""} dans vos anciens quiz.`
          : "Rien de nouveau dans vos anciens quiz.",
      );
    });
  const remove = async (id: string, label: string) => {
    if (!(await confirm({ title: "Retirer cette erreur ?", message: `${label} ne reviendra plus dans La Revanche.`, confirmLabel: "Retirer" }))) return;
    await run("", async () => {
      const response = await fetch(endpoint, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ id }) });
      if (!response.ok) throw new Error((await response.json()).error || "Impossible de retirer cette erreur.");
      await refresh();
    });
  };

  const active = overview.points.filter((point) => point.status === "active");
  const beaten = overview.points.filter((point) => point.status === "beaten");
  const next = overview.next.flatMap((id) => overview.points.find((point) => point.id === id) ?? []);
  const errors = `${next.length} erreur${next.length > 1 ? "s" : ""}`;
  // One round a day is enough; more is offered, never asked.
  const ready = !overview.session && overview.due > 0 && !overview.doneToday;
  const title = overview.session
    ? "Votre manche est commencée"
    : !active.length
      ? "Rien à corriger pour le moment"
      : overview.doneToday
        ? "C’est fait pour aujourd’hui"
        : overview.due
          ? `${errors} à corriger aujourd’hui`
          : "Rien à corriger aujourd’hui";
  const explain = !next.length
    ? "Quand vous vous trompez dans une activité de grammaire ou de vocabulaire, l’erreur arrive ici toute seule."
    : overview.session
      ? "Vos réponses sont gardées : continuez quand vous voulez."
      : ready
        ? "Vous complétez quelques phrases nouvelles sur ces erreurs. Environ 5 minutes."
        : overview.doneToday
          ? "Revenez demain, ou faites encore une manche si vous en avez envie."
          : `Prochaine manche : ${day(active[0].dueKey)}. Vous pouvez aussi prendre de l’avance.`;
  const seedButton = (
    <ControlButton variant={active.length ? "quiet" : "secondary"} size="comfortable" disabled={!!busy} icon={busy === "seed" ? <Spinner /> : <AiIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void seed()}>
      {busy === "seed" ? "Lecture de vos anciens quiz…" : "Chercher dans mes anciens quiz"}
    </ControlButton>
  );
  return (
    <div className={s.page}>
      <PageWash />
      {confirmDialog}
      <header className={s.screen}>
        <h1 className={t.pageTitle}><French text="La Revanche" /></h1>
        <p className={t.body}><French text="Corrigez ici les erreurs faites dans vos activités." /></p>
      </header>
      <ErrorMessage message={error} report="Revanche: preparation" />
      {notice && (
        <p className={t.body} role="status">
          {notice}
        </p>
      )}
      {session ? (
        <Round
          session={session}
          busy={busy === "finish"}
          onSession={setSession}
          onFinish={() =>
            void run("finish", async () => {
              const finished = (await post<{ session: RevancheSessionView }>(endpoint, { action: "finish", id: session.id })).session;
              // A point beaten for good gets its own sound; the end of the round otherwise.
              playSound((finished.result as { beaten?: boolean }[] | null)?.some((item) => item.beaten) ? "revanche" : "activity-done");
              setSession(finished);
              await refresh();
            })
          }
          onLeave={() => void run("", async () => { await refresh(); setSession(null); })}
        />
      ) : (
        <>
          <Surface as="section" material="panel" padding="none" className={s.panel} aria-label="Aujourd’hui">
            <div className={s.screen}>
              <h2 className={t.panelTitle}><French text={title} /></h2>
              <p className={t.body} role={busy === "start" ? "status" : undefined}>
                <French text={busy === "start" ? "Vos phrases sont en préparation. Comptez environ trois minutes." : explain} />
              </p>
            </div>
            {(ready || overview.session) && (
              <ul className={s.today}>
                {next.map((point) => (
                  <li key={point.id} className={s.mistake}>
                    <Mistake point={point} />
                  </li>
                ))}
              </ul>
            )}
            <div className={s.actions}>
              {next.length > 0 ? (
                <ControlButton variant={ready || overview.session ? "primary" : "secondary"} size="comfortable" disabled={!!busy} icon={busy === "start" ? <Spinner /> : <PlayIcon size={iconSize.md} aria-hidden="true" />} onClick={() => void start()}>
                  {busy === "start" ? "Préparation…" : overview.session ? "Continuer" : ready ? "Commencer" : overview.doneToday ? "Encore une manche" : "Prendre de l’avance"}
                </ControlButton>
              ) : (
                seedButton
              )}
            </div>
            {ready && <p className={t.meta}><French text="Réussie trois jours différents, une erreur quitte la liste." /></p>}
          </Surface>
          {overview.points.length > 0 && (
            <Fold icon={HistoryIcon} label="Toutes mes erreurs" count={active.length}>
              <section className={s.all} aria-label="Toutes mes erreurs">
                <ul className={s.points}>
                  {active.map((point) => (
                    <li key={point.id} className={s.point}>
                      <span className={s.row}>
                        <span className={s.pointName}><French text={point.label} /></span>
                        <Wins count={point.wins} />
                        <ControlButton variant="icon" size="inline" tooltip={`Retirer ${point.label}`} disabled={!!busy} onClick={() => void remove(point.id, point.label)}>
                          <DismissIcon size={iconSize.sm} aria-hidden="true" />
                        </ControlButton>
                      </span>
                    </li>
                  ))}
                  {beaten.map((point) => (
                    <li key={point.id} className={s.point}>
                      <span className={s.row}>
                        <span className={s.pointName}><French text={point.label} /></span>
                        <span className={t.meta}><French text="Corrigée" /></span>
                      </span>
                    </li>
                  ))}
                </ul>
                {active.length > 0 && <div className={s.actions}>{seedButton}</div>}
              </section>
            </Fold>
          )}
        </>
      )}
    </div>
  );
}

function Round({ session, busy, onSession, onFinish, onLeave }: { session: RevancheSessionView; busy: boolean; onSession: (next: RevancheSessionView) => void; onFinish: () => void; onLeave: () => void }) {
  const [index, setIndex] = useState(() => {
    const open = session.steps.findIndex((step) => !stepDone(step, session.progress));
    return open < 0 ? session.steps.length - 1 : open;
  });
  const step = session.steps[index];
  const last = index === session.steps.length - 1;
  const play = async (input: PlayInput) => {
    const { session: next } = await post<{ session: RevancheSessionView }>(endpoint, { action: "play", id: session.id, ...input });
    soundAnswer(input, next.progress);
    onSession(next);
  };
  if (session.result)
    return (
      <Surface as="section" material="panel" padding="none" className={`${s.panel} motion-enter`} aria-label="Résultat">
        <h2 className={t.panelTitle}>{session.result.every((item) => item.won) ? "Tout est réussi" : session.result.some((item) => item.won) ? "Vous avancez" : "À retravailler demain"}</h2>
        <ul className={s.points}>
          {session.result.map((item) => (
            <li key={item.id} className={s.point}>
              <span className={s.pointHead}>
                <span className={s.pointName}>{item.label}</span>
                <span className={s.actions}>
                  <Badge tone={item.won ? "correct" : "incorrect"} icon={item.won ? <CorrectIcon size={iconSize.xs} aria-hidden="true" /> : <HistoryIcon size={iconSize.xs} aria-hidden="true" />}>
                    {item.won ? "Réussi" : "À revoir"}
                  </Badge>
                  <Wins count={item.beaten ? WINS_TO_BEAT : item.wins} />
                </span>
              </span>
              <span className={t.meta}>
                {item.beaten ? "Réussie trois jours différents : cette erreur quitte la liste." : `${item.right} bonne${item.right > 1 ? "s" : ""} réponse${item.right > 1 ? "s" : ""} sans aide sur ${item.total}. ${item.won ? "Elle reviendra dans quelques jours, pour vérifier." : "Elle reviendra demain, avec d’autres phrases."}`}
              </span>
            </li>
          ))}
        </ul>
        <div className={s.actions}>
          <ControlButton variant="primary" size="comfortable" icon={<CorrectIcon size={iconSize.md} aria-hidden="true" />} onClick={onLeave}>
            Terminer
          </ControlButton>
        </div>
      </Surface>
    );
  return (
    <Surface as="section" material="panel" padding="none" className={s.panel} aria-label="Revanche en cours" data-revanche>
      <ProgressBar value={session.steps.filter((item) => stepDone(item, session.progress)).length} max={session.steps.length} label="Avancement de la revanche" colour="var(--screen-tint)" />
      <div className={s.head}>
        <span className={t.meta}>
          {index + 1} sur {session.steps.length}
        </span>
        <ControlButton variant="quiet" size="row" icon={<BackIcon size={iconSize.md} aria-hidden="true" />} onClick={onLeave}>
          Faire une pause
        </ControlButton>
      </div>
      <AtelierStepView key={step.id} reveal step={step} progress={session.progress} plainWords continueLabel={last ? "Voir le résultat" : "Continuer"} onPlay={play} onContinue={() => (last ? !busy && onFinish() : setIndex(index + 1))} />
    </Surface>
  );
}
