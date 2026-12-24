// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import Link from "next/link";
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { AudioCast, AudioCost, AudioPath, AudioTrouble, AudioVersions, AudioVoices, AudioWait, audioCard as c, audioVoice, type AudioRow } from "@/components/audio/AudioCard";
import ElevenVoiceBrowser from "@/components/settings/ElevenVoiceBrowser";
import ElevenVoicePreview from "@/components/settings/ElevenVoicePreview";
import ControlButton from "@/components/ui/ControlButton";
import { ReportFailureButton } from "@/components/ui/ProblemReport";
import { AddIcon, AiIcon, ContinueIcon, LaterIcon, LoadingIcon, PremiumVoiceIcon, RefreshIcon, iconSize } from "@/components/ui/icons";
import type { AudioExercise } from "@/lib/activity-audio-exercise";
import type { ActivityAudioVersion } from "@/lib/activity-audio-versions";
import { creditsWord } from "@/lib/audio/premium-flow";
import type { ListeningAudio } from "@/lib/listening-audio";
import { motionMs } from "@/lib/motion";
import { engines, useActivityAudioStudio } from "./useActivityAudioStudio";
import s from "./ActivityAudioStudio.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
const dateOf = (version: ActivityAudioVersion) => (version.createdAt ? new Date(version.createdAt).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
const ENGINE_IDS = engines.map((one) => one.id);

/** The voices of a listening activity: the round button by its player, and the card under it, one thing at a time. */
export default function ActivityAudioStudio({ attemptId, exercise: inputExercise, face, onSelect, onChecked }: {
  attemptId: string;
  exercise: AudioExercise;
  /** The face each speaker has in the player. */
  face: (speakerId: string) => string;
  onSelect: (audio: ListeningAudio | null) => void;
  /** Once the kept recordings have been looked up, whether or not one was chosen (12.3). */
  onChecked?: () => void;
}) {
  const [open, setOpen] = useState(false), [closing, setClosing] = useState(false), [picking, setPicking] = useState(false), [changing, setChanging] = useState("");
  const root = useRef<HTMLDivElement>(null), card = useRef<HTMLElement>(null), timer = useRef<number | undefined>(undefined), dismiss = useRef(() => {});
  const studio = useActivityAudioStudio({ attemptId, exercise: inputExercise, onSelect, onChecked, onStarted: () => { setPicking(false); dismiss.current(); } });
  const { exercise, provider, versions, selected, account, voices, quote, setQuote, busy, error, setError, aiReady, ready, refining, estimating, active, percent } = studio;
  dismiss.current = () => {
    if (!open || closing) return;
    setClosing(true);
    timer.current = window.setTimeout(() => { setOpen(false); setClosing(false); setChanging(""); }, motionMs("--motion-exit"));
  };
  useEffect(() => () => window.clearTimeout(timer.current), []);
  useEffect(() => {
    if (!open) return;
    // A question or a popup of its own: answering it must not close the card behind it.
    const outside = (event: PointerEvent) => { if (!(event.target as Element | null)?.closest?.("dialog") && !root.current?.contains(event.target as Node)) dismiss.current(); };
    const escape = (event: KeyboardEvent) => { if (event.key === "Escape" && !document.querySelector("dialog[open]")) dismiss.current(); };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => { document.removeEventListener("pointerdown", outside); document.removeEventListener("keydown", escape); };
  }, [open]);
  useLayoutEffect(() => {
    const panel = card.current;
    if (!open || !panel) return;
    if (!panel.matches(":popover-open")) panel.showPopover();
    const place = () => {
      const anchor = root.current?.getBoundingClientRect();
      if (!anchor) return;
      panel.style.left = `${Math.max(12, Math.min(anchor.right - panel.offsetWidth, innerWidth - panel.offsetWidth - 12))}px`;
      panel.style.top = `${Math.max(12, Math.min(anchor.bottom + 8, innerHeight - panel.offsetHeight - 12))}px`;
    };
    place();
    const resize = new ResizeObserver(place);
    resize.observe(panel);
    addEventListener("resize", place);
    addEventListener("scroll", place, true);
    return () => { resize.disconnect(); removeEventListener("resize", place); removeEventListener("scroll", place, true); };
  }, [open]);

  const isReady = (one: ActivityAudioVersion) => one.status === "ready" && !!one.audio;
  const heard = versions.find((one) => one.id === selected && isReady(one)), paid = (quote?.provider ?? provider) === "elevenlabs";
  const step = estimating ? "preparing" : quote ? "cost" : picking ? "pick" : "heard";
  const person = exercise.speakers.find((one) => one.id === changing);
  /** The faces, with the voices of the version shown, or those a new one would take. */
  const cast = (from?: ActivityAudioVersion) => (
    <AudioCast
      people={exercise.speakers.map((one) => {
        const actor = from ? undefined : account.voices?.find((voice) => voice.id === voices[one.id]);
        const voice = from ? from.voiceNames?.[one.id]?.split(" - ")[0] || "Voix choisie pour vous" : provider !== "elevenlabs" ? "Voix choisie pour vous" : actor?.name.split(" - ")[0] || "Choisir une voix";
        return { id: one.id, name: one.name, gender: one.gender, seed: face(one.id), voice, sample: !from && provider === "elevenlabs" ? <ElevenVoicePreview url={actor?.preview} name={actor?.name || one.name} /> : undefined };
      })}
      onChange={!from && provider === "elevenlabs" && account.configured ? setChanging : undefined}
    />
  );
  const rows = versions.map((one): AudioRow => {
    const running = one.status === "running" || one.status === "queued", draft = one.status === "quoted", stopped = !isReady(one) && !running && !draft, name = `${audioVoice(one.provider).name}, ${dateOf(one)}`;
    const credits = one.chargedCredits ?? (draft && one.provider === "elevenlabs" ? one.estimatedCredits : 0);
    return {
      id: one.id, voice: one.provider, state: one.id === heard?.id ? "heard" : running ? "working" : draft ? "draft" : stopped ? "stopped" : "ready",
      about: [running && one.stage, dateOf(one), credits > 0 && (one.chargedCredits !== undefined ? creditsWord(credits) : `≈\u00a0${creditsWord(credits)}`)].filter(Boolean).join(" · "),
      share: running ? percent(one) : undefined, error: one.error, report: stopped && <ReportFailureButton where="Activity audio" error={one.error} />,
      act: running ? undefined
        : draft ? { label: "Voir le coût", name: `Voir le coût : ${name}`, run: () => { setError(""); setQuote(one); } }
        : stopped ? (one.id === "legacy" ? undefined : { label: "Reprendre", name: `Reprendre : ${name}`, run: () => void studio.retryVersion(one) })
        : { label: "Écouter", name: `Écouter l’enregistrement : ${name}`, run: () => studio.choose(one) },
      onDelete: one.id === "legacy" || running ? undefined : () => void studio.removeVersion(one),
    };
  });

  const back = () => {
    setError("");
    if (person) return setChanging("");
    if (quote) { setQuote(null); return setPicking(true); }
    setPicking(false);
  };
  const failed = step === "pick" && !!error;
  const retry = <ControlButton variant="primary" size="row" icon={<RefreshIcon {...md} />} disabled={busy || !ready} onClick={() => void studio.estimate()}>Réessayer la préparation</ControlButton>;
  const views: Record<typeof step, { label: string; title: string; text?: ReactNode; body?: ReactNode; foot?: ReactNode }> = {
    heard: {
      label: "Versions audio conservées",
      title: heard ? audioVoice(heard.provider).name : active ? "L’audio se crée" : "Pas encore de voix",
      text: heard ? "C’est la voix de ce dialogue en ce moment." : active ? "Vous pouvez continuer pendant ce temps." : "Donnez une voix à ce dialogue pour l’écouter.",
      body: rows.length > 0 && <AudioVersions rows={rows} disabled={busy} />,
      foot: <ControlButton variant="primary" size="row" icon={<AddIcon {...md} />} aria-label="Nouvelle version audio" disabled={busy || active} onClick={() => { setError(""); setPicking(true); }}>{versions.length ? "Nouvelle version" : "Créer une voix"}</ControlButton>,
    },
    pick: {
      label: "Réglages audio et voix",
      title: failed ? "La préparation s’est arrêtée" : "Quelle voix ?",
      text: failed ? undefined : provider !== "elevenlabs" ? "Cette voix est gratuite." : account.configured ? "Vous verrez le coût avant de dire oui." : <>Connectez d’abord votre compte dans <Link href="/settings?tab=audio">Réglages</Link>.</>,
      body: <><AudioVoices ids={ENGINE_IDS} value={provider} onPick={(id) => { setError(""); studio.pickEngine(id); }} />{provider === "elevenlabs" && account.configured && cast()}</>,
      foot: failed ? <><ReportFailureButton where="Activity audio: preparation" error={error} />{retry}</> : <ControlButton variant="primary" size="row" icon={<ContinueIcon {...md} />} disabled={busy || active || !aiReady || !ready} onClick={() => void studio.estimate()}>{provider === "elevenlabs" ? "Voir le coût" : "Préparer"}</ControlButton>,
    },
    preparing: {
      label: "Préparation audio",
      title: refining ? "On met le ton…" : "On prépare les voix…",
      text: refining ? "Chaque réplique reçoit son intention, puis le coût est calculé." : "Les voix et les passages de votre nouvelle écoute.",
      body: <AudioWait>Vous pouvez fermer et continuer : ce sera ici, sous le bouton audio.</AudioWait>,
    },
    cost: {
      label: "Préparation audio",
      title: "Prête à créer",
      text: paid ? "Une dernière confirmation avant de dépenser." : "Elle rejoindra vos versions.",
      body: quote && <AudioCost paid={paid} credits={quote.estimatedCredits} remaining={account.remaining} />,
      foot: (
        <>
          <ControlButton variant="quiet" size="row" icon={<LaterIcon {...md} />} aria-label="Garder la préparation pour plus tard" onClick={() => { setQuote(null); setPicking(false); setError(""); }}>Plus tard</ControlButton>
          <ControlButton variant="primary" size="row" icon={<AiIcon {...md} />} aria-label="Générer cette version audio" disabled={busy || active} onClick={() => void studio.generate()}>Créer l’audio</ControlButton>
        </>
      ),
    },
  };
  const view = views[step];
  return (
    <div ref={root} className={s.studio} data-closing={closing || undefined} aria-label="Studio audio de l’activité">
      <ControlButton variant="icon" className={s.trigger} tooltip="Studio audio" aria-label="Studio audio" aria-expanded={open} data-active={active || undefined} onClick={() => {
        if (open && !closing) return dismiss.current();
        window.clearTimeout(timer.current);
        setClosing(false);
        setOpen(true);
      }}>
        {busy ? <LoadingIcon {...md} className="motion-turn" /> : <PremiumVoiceIcon {...md} />}
        {active && <span className={`${s.triggerDot} motion-breathe`} aria-hidden="true" />}
      </ControlButton>
      <span className={s.summary} role="status">{estimating ? "Préparation de l’interprétation…" : active ? "Génération en cours…" : versions.some(isReady) ? "Audio prêt" : "Préparer une version audio"}</span>
      {open && (
        <section ref={card} popover="manual" role="region" aria-label={view.label} className={`${c.card} ${s.panel} ${closing ? "motion-exit" : "motion-enter"}`}>
          {step !== "heard" && step !== "preparing" && <AudioPath at={step === "cost" ? 1 : 0} onBack={back} />}
          {person ? (
            <ElevenVoiceBrowser gender={person.gender} onClose={() => setChanging("")} onChoose={(voice) => { studio.pickVoice(person.id, voice); setChanging(""); }} />
          ) : (
            <div key={step} className={`${c.step} motion-step-forward`}>
              {step !== "pick" && cast(step === "cost" ? quote ?? undefined : step === "heard" ? heard : undefined)}
              <h2>{view.title}</h2>
              {view.text && <p>{view.text}</p>}
              {error && <AudioTrouble>{error}</AudioTrouble>}
              {view.body}
              {view.foot && <footer className={c.foot}>{view.foot}</footer>}
            </div>
          )}
        </section>
      )}
      {studio.confirmDialog}
    </div>
  );
}
