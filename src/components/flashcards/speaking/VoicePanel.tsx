// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import Link from "next/link";
import { useState, type ReactNode } from "react";
import ListeningAvatar from "../ListeningAvatar";
import type { AudioStudio } from "../useActivityAudioStudio";
import ElevenVoiceBrowser from "@/components/settings/ElevenVoiceBrowser";
import ElevenVoicePreview from "@/components/settings/ElevenVoicePreview";
import { ReportFailureButton } from "@/components/ui/ProblemReport";
import SoundBars from "@/components/ui/SoundBars";
import SurfaceButton from "@/components/ui/SurfaceButton";
import TooltipButton from "@/components/ui/TooltipButton";
import { CorrectIcon, CreditsIcon, DeleteIcon, FreeListenIcon, LibraryIcon, ListenIcon, LoadingIcon, LocalEngineIcon, PlayIcon, PremiumVoiceIcon, ProfileIcon, RefreshIcon, RestartIcon, WarningIcon, iconSize } from "@/components/ui/icons";
import type { ActivityAudioVersion } from "@/lib/activity-audio-versions";
import { creditsWord } from "@/lib/audio/premium-flow";
import type { Speaker } from "./model";
import type { Voice } from "./voice";
import s from "./Speaking.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const, lg = { size: iconSize.lg, "aria-hidden": true } as const;
/** The first one speaks live and needs no version; the others are recorded once, then kept. */
const ENGINES = [
  { id: "app", name: "Voix de l’app", text: "Prête tout de suite", paid: false, icon: ListenIcon },
  { id: "elevenlabs", name: "Voix premium", text: "Dialogue expressif, joué comme une scène", paid: true, icon: PremiumVoiceIcon },
  { id: "local-natural", name: "Locale, naturelle", text: "Expressive, créée sur votre ordinateur", paid: false, icon: LocalEngineIcon },
  { id: "local-design", name: "Locale, voix décrites", text: "Un timbre imaginé pour chaque personne", paid: false, icon: ProfileIcon },
  { id: "standard", name: "Français standard", text: "Claire et simple, vite créée", paid: false, icon: FreeListenIcon },
] as const;
type EngineId = (typeof ENGINES)[number]["id"];
const engineOf = (id: string) => ENGINES.find((one) => one.id === id) ?? { id, name: "Audio existant", text: "", paid: false, icon: FreeListenIcon };
const isReady = (version: ActivityAudioVersion) => version.status === "ready" && !!version.audio;
export type VoiceTab = "voice" | "cast" | "versions";
export type Voices = {
  studio: AudioStudio;
  /** A recorded version speaks, when there is one; else the live voice. */
  recorded: boolean;
  onRecorded: (on: boolean) => void;
  tab: VoiceTab;
  onTab: (tab: VoiceTab) => void;
  people: { name: string; by: Speaker; sample: string }[];
  voice: Voice;
  /** Lines the version in use does not hold yet, and what recording them costs. */
  gap: { count: number; options: number; credits: number; busy: boolean; onRecord: () => void };
};
/** The version heard now, if any. */
export const versionInUse = ({ studio, recorded }: Pick<Voices, "studio" | "recorded">) => (recorded ? studio.versions.find((one) => one.id === studio.selected && isReady(one)) : undefined);

/** The voices of the scene: which one, who speaks with it, and the versions already made. */
export default function VoicePanel(props: Voices) {
  const { studio, recorded, tab, onTab } = props, engine: EngineId = recorded ? (studio.provider as EngineId) : "app";
  const tabs = [{ id: "voice", label: "La voix" }, { id: "cast", label: "Qui parle" }, { id: "versions", label: "Vos versions", count: studio.versions.length }] as const;
  const step = studio.estimating ? "preparing" : studio.quote ? "cost" : "pick";
  return (
    <div className={s.sheet} data-voices="">
      <nav className={s.rounds} aria-label="Les réglages de la voix">{tabs.map((one) => <SurfaceButton key={one.id} aria-current={tab === one.id ? "true" : undefined} onClick={() => onTab(one.id)}>{one.label}{"count" in one && one.count > 0 && <i>{one.count}</i>}</SurfaceButton>)}</nav>
      <div key={`${tab}-${step}`} className={`${s.pane} motion-fade-in`}>
        {studio.error && <p className={s.alert} role="alert"><WarningIcon {...md} /><span>{studio.error}</span>{tab === "voice" && recorded && <Act icon={<RefreshIcon {...md} />} disabled={studio.busy || !studio.ready} onClick={() => void studio.estimate()}>Réessayer</Act>}</p>}
        {tab === "voice" && (step === "pick" ? <Pick {...props} engine={engine} /> : step === "preparing"
          ? <div className={s.wait2} role="status"><i><LoadingIcon size={iconSize.xl} className="motion-turn" aria-hidden="true" /></i><b>{engineOf(engine).name} prépare la scène</b><small>{studio.refining ? "Le ton de chaque réplique, puis ce que cela coûte." : "Les voix et les passages."} Vous pouvez commencer sans attendre.</small></div>
          : <Cost {...props} />)}
        {tab === "cast" && <Cast {...props} engine={engine} />}
        {tab === "versions" && <Versions {...props} />}
      </div>
    </div>
  );
}

const Act = ({ icon, children, disabled, onClick }: { icon: ReactNode; children: ReactNode; disabled?: boolean; onClick: () => void }) => <SurfaceButton className={s.act} disabled={disabled} onClick={onClick}>{icon}{children}</SurfaceButton>;
function Hear({ id, text, by, voice, tip = "Écouter" }: { id: string; text: string; by: Speaker; voice: Voice; tip?: string }) {
  const on = voice.now?.key === id;
  return <TooltipButton className={s.quiet} tooltip={on ? "Arrêter" : tip} aria-label={on ? "Arrêter" : tip} onClick={() => (on ? voice.stop() : voice.play(id, text, by))}>{on ? <SoundBars /> : <PlayIcon {...md} />}</TooltipButton>;
}

function Pick({ studio, onRecorded, people, voice, engine }: Voices & { engine: EngineId }) {
  const pick = (id: EngineId) => {
    voice.stop();
    studio.setError("");
    onRecorded(id !== "app");
    if (id === "app") return;
    studio.pickEngine(id);
    const kept = studio.versions.find((one) => one.provider === id && isReady(one));
    if (kept) studio.choose(kept); else studio.clear();
  };
  return (
    <ul className={s.engines} role="radiogroup" aria-label="La voix">
      {ENGINES.map(({ id, name, text, paid, icon: Icon }) => {
        const picked = engine === id, made = studio.versions.some((one) => one.provider === id && isReady(one));
        return (
          <li key={id} data-on={picked || undefined}>
            <SurfaceButton role="radio" aria-checked={picked} onClick={() => pick(id)}><i>{picked ? <CorrectIcon {...lg} /> : <Icon {...lg} />}</i><span><b>{name}</b><small>{text}</small></span><em data-paid={paid || undefined}>{made ? "Déjà créée" : paid ? "Crédits" : "Gratuite"}</em></SurfaceButton>
            {id === "app" && engine === "app" && <Hear id="extract" text={people[0].sample} by={people[0].by} voice={voice} tip="Écouter un extrait" />}
          </li>
        );
      })}
    </ul>
  );
}

const faceFor = (people: Voices["people"], id: string) => people.find((one) => one.by.id === id)?.by;

/** What a version costs, before anything is made. */
function Cost({ studio, people }: Voices) {
  const version = studio.quote!, paid = version.provider === "elevenlabs", left = studio.account.remaining, short = paid && typeof left === "number" && left < version.estimatedCredits;
  return (
    <div className={s.cost}>
      <h3>{engineOf(version.provider).name}, prête à créer</h3>
      <p><strong>{paid ? `≈ ${version.estimatedCredits.toLocaleString("fr-FR")}` : "0"}</strong><span>crédit{paid && version.estimatedCredits !== 1 ? "s" : ""}<small>{!paid ? "Rien n’est débité." : typeof left !== "number" ? "Utilisés sur votre compte voix premium." : short ? `Votre compte en a ${left.toLocaleString("fr-FR")} : ce n’est pas assez.` : `Il en restera environ ${(left - version.estimatedCredits).toLocaleString("fr-FR")}.`}</small></span></p>
      {paid && typeof left === "number" && left > 0 && <i className={s.gauge} aria-hidden="true"><u style={{ width: `${Math.min(100, (version.estimatedCredits / left) * 100)}%` }} /></i>}
      <ul>{studio.exercise.speakers.map((one) => { const face = faceFor(people, one.id); return <li key={one.id}>{face && <ListeningAvatar small seed={face.seed} gender={face.gender} />}<span><b>{one.name}</b><small>{version.voiceNames?.[one.id] ?? "Voix choisie pour vous"}</small></span></li>; })}</ul>
      <small>Toute la scène et toutes les façons de répondre, pièges compris : la voix ne trahit pas la bonne réponse.{paid && " Une dernière confirmation vous sera demandée avant de dépenser des crédits."}</small>
    </div>
  );
}

function Cast({ studio, people, voice, engine }: Voices & { engine: EngineId }) {
  const [looking, setLooking] = useState<string | null>(null), paid = engine === "elevenlabs", person = studio.exercise.speakers.find((one) => one.id === looking);
  if (person && paid) return <ElevenVoiceBrowser gender={person.gender} onClose={() => setLooking(null)} onChoose={(choice) => { studio.pickVoice(person.id, choice); setLooking(null); }} />;
  return (
    <>
      <ul className={s.people}>
        {people.map((one) => {
          const actor = studio.account.voices?.find((which) => which.id === studio.voices[one.by.id]), key = `cast-${one.by.id}`;
          return (
            <li key={one.by.id}><ListeningAvatar small seed={one.by.seed} gender={one.by.gender} speaking={voice.now?.key === key && voice.now.loud} /><b>{one.name}</b><small>{paid ? actor?.name ?? "Voix à choisir" : engine === "app" ? "Voix de l’app" : "Voix choisie pour vous"}</small><div>{paid ? <ElevenVoicePreview url={actor?.preview} name={actor?.name ?? one.name} /> : engine === "app" && <Hear id={key} text={one.sample} by={one.by} voice={voice} tip={`Écouter : ${one.name}`} />}{paid && <Act icon={<LibraryIcon {...md} />} disabled={!studio.account.configured} onClick={() => setLooking(one.by.id)}>Changer</Act>}</div></li>
          );
        })}
      </ul>
      <p className={s.note}>{paid
        ? <><CreditsIcon {...md} /><span>{!studio.account.configured ? "Connectez votre compte voix premium. " : typeof studio.account.remaining === "number" ? `${creditsWord(studio.account.remaining)} sur votre compte. ` : ""}<Link href="/settings?tab=audio">{studio.account.configured ? "Gérer dans Réglages" : "Ouvrir Réglages"}</Link></span></>
        : <><ListenIcon {...md} /><span>{engine === "app" ? <>Votre voix habituelle se choisit dans <Link href="/settings?tab=audio">Réglages</Link>.</> : "Ces voix sont attribuées selon les rôles, sans crédit. Avec la voix premium, vous choisissez chaque personne."}</span></>}</p>
    </>
  );
}

const dateOf = (version: ActivityAudioVersion) => (version.createdAt ? new Date(version.createdAt).toLocaleString("fr-FR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
function Versions(props: Voices) {
  const { studio, onRecorded, onTab, voice, gap } = props, used = versionInUse(props);
  if (!studio.versions.length) return <div className={s.wait2}><i><PremiumVoiceIcon size={iconSize.xl} aria-hidden="true" /></i><b>Aucune version pour l’instant</b><small>Choisissez une voix à créer : elle sera gardée ici.</small></div>;
  const engineId = (one: ActivityAudioVersion) => ENGINES.some((which) => which.id === one.provider);
  return (
    <ul className={s.versions}>
      {studio.versions.map((one) => {
        const { name, icon: Icon } = engineOf(one.provider), ready = isReady(one), running = one.status === "running" || one.status === "queued", failed = one.status === "failed", on = used?.id === one.id, credits = one.chargedCredits ?? (one.provider === "elevenlabs" ? one.estimatedCredits : 0);
        const state = on ? "En écoute" : ready ? "Prête à écouter" : running ? (one.status === "queued" ? "En attente" : "En création") : failed ? "Interrompue" : "Préparée, sans audio";
        return (
          <li key={one.id} data-on={on || undefined}>
            <i>{running ? <LoadingIcon {...lg} className="motion-turn" /> : failed ? <WarningIcon {...lg} /> : <Icon {...lg} />}</i>
            <span><b>{name}</b><small data-failed={failed || undefined}>{[state + (running && one.completed > 0 ? ` · ${studio.percent(one)}\u00a0%` : ""), dateOf(one), credits > 0 ? (one.chargedCredits !== undefined ? creditsWord(credits) : `≈\u00a0${creditsWord(credits)}`) : ""].filter(Boolean).join(" · ")}</small></span>
            {on ? <CorrectIcon {...lg} />
              : ready ? <Act icon={<PlayIcon {...md} />} onClick={() => { voice.stop(); if (engineId(one)) studio.pickEngine(one.provider as Exclude<EngineId, "app">); onRecorded(true); studio.choose(one); }}>Choisir</Act>
                : one.status === "quoted" ? <Act icon={<CreditsIcon {...md} />} onClick={() => { if (engineId(one)) studio.pickEngine(one.provider as Exclude<EngineId, "app">); onRecorded(true); studio.clear(); studio.setError(""); studio.setQuote(one); onTab("voice"); }}>Voir le coût</Act>
                  : failed && one.id !== "legacy" ? <Act icon={<RestartIcon {...md} />} disabled={studio.busy} onClick={() => void studio.retryVersion(one)}>Reprendre</Act> : null}
            {one.id !== "legacy" && !running && <TooltipButton className={s.quiet} tooltip="Supprimer" aria-label={`Supprimer : ${name}, ${dateOf(one)}`} disabled={studio.busy} onClick={() => void studio.removeVersion(one)}><DeleteIcon {...md} /></TooltipButton>}
            {running && <u role="progressbar" aria-label="La création de l’audio" aria-valuenow={studio.percent(one)} style={{ width: `${studio.percent(one)}%` }} />}
            {failed && one.error && <p>{one.error}<ReportFailureButton where="Activity audio" error={one.error} /></p>}
            {on && gap.options > 0 && !gap.count && <p>{gap.options} façons de répondre n’ont pas cette voix : elles passent avec la voix de l’app. Une nouvelle version les contiendra toutes.</p>}
            {on && gap.count > 0 && <p>{gap.count === 1 ? "Une de vos répliques passe" : `${gap.count} de vos répliques passent`} encore avec la voix de l’app.<Act icon={gap.busy ? <LoadingIcon {...md} className="motion-turn" /> : <PremiumVoiceIcon {...md} />} disabled={gap.busy} onClick={gap.onRecord}>{gap.busy ? "Enregistrement…" : `Les enregistrer · ≈ ${gap.credits} crédits`}</Act></p>}
          </li>
        );
      })}
    </ul>
  );
}
