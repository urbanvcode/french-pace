// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useRef, useState, type CSSProperties, type ReactNode } from "react";
import AudioTransport, { clockTime } from "@/components/ui/AudioTransport";
import Chip from "@/components/ui/Chip";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import PageWash from "@/components/ui/PageWash";
import { LoadingRow, ProgressBar } from "@/components/ui/Progress";
import Rating from "@/components/ui/Rating";
import SelectionGlide from "@/components/ui/SelectionGlide";
import SoundBars from "@/components/ui/SoundBars";
import Surface from "@/components/ui/Surface";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextArea from "@/components/ui/TextArea";
import TickBloom from "@/components/ui/TickBloom";
import Toggle from "@/components/ui/Toggle";
import {
  ConsensusIcon,
  AudioFileIcon,
  BackIcon,
  BySpeakerIcon,
  CinemaIcon,
  ConcealIcon,
  ConfirmIcon,
  ConversationIcon,
  CopyIcon,
  DeleteIcon,
  DepartureIcon,
  DialogueIcon,
  HotelIcon,
  KeepIcon,
  ListenIcon,
  LoadingIcon,
  LocalEngineIcon,
  OnlineEngineIcon,
  PauseIcon,
  PerformanceIcon,
  PlayIcon,
  PremiumVoiceIcon,
  PronunciationIcon,
  RefreshIcon,
  RestartIcon,
  RevealIcon,
  SaveIcon,
  SelectedIcon,
  SetAsideIcon,
  SourceAudioIcon,
  TimingIcon,
  TopicDailyIcon,
  VoiceIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import { stopFrenchAudio } from "@/lib/audioSettings";
import {
  labCast,
  labPerformanceAt,
  labMetrics,
  labProfiles,
  labScenarios,
  type LabAvailability,
  type LabRating,
  type LabRun,
} from "@/lib/audio-lab";
import { premiumSpend } from "@/lib/audio/premium-flow";
import type { ElevenLabConfig } from "@/lib/audio-lab-elevenlabs";
import s from "./AudioLab.module.css";
import ElevenLabsLab from "./ElevenLabsLab";

type Snapshot = { availability: LabAvailability[]; runs: LabRun[] };
type IconType = typeof ConversationIcon;

/** What each test scenario is about, as its tile's icon. */
const SCENARIO_ICONS: Record<string, IconType> = {
  "hotel-early-departure": DepartureIcon,
  "library-cinema-phrased": TimingIcon,
  "library-cinema": CinemaIcon,
  "forgotten-bag": TopicDailyIcon,
  solo: BySpeakerIcon,
  pronunciation: PronunciationIcon,
  hotel: HotelIcon,
  everyday: ConsensusIcon,
};
/** Where an engine runs: the paid cloud voice, Edge's online voices, or this computer. */
const engineIcon = (id: string): IconType =>
  id === "elevenlabs-v4" ? PremiumVoiceIcon : id === "edge" ? OnlineEngineIcon : LocalEngineIcon;

async function command(body: unknown) {
  const response = await fetch("/api/audio-lab", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const value = await response.json();
  if (!response.ok) throw new Error(value.error || "La demande a échoué.");
  return value as { run?: LabRun };
}

/** A part of a panel: its title with an icon, a meta line, and utilities on the right. */
function Block({
  icon,
  title,
  meta,
  actions,
  level = 2,
}: {
  icon: ReactNode;
  title: string;
  meta?: ReactNode;
  actions?: ReactNode;
  level?: 2 | 3;
}) {
  const Heading = level === 2 ? "h2" : "h3";
  return (
    <header className={s.blockHead}>
      <div className={s.blockText}>
        <Heading className={`${level === 2 ? t.panelTitle : `${t.body} ${s.subTitle}`} ${s.title}`}>
          <span className={s.titleIcon} aria-hidden="true">
            {icon}
          </span>
          {title}
        </Heading>
        {meta && <p className={t.meta}>{meta}</p>}
      </div>
      {actions && <div className={s.blockActions}>{actions}</div>}
    </header>
  );
}

function ListeningReview({
  run,
  onSaved,
  onError,
}: {
  run: LabRun;
  onSaved: (run: LabRun) => void;
  onError: (message: string) => void;
}) {
  const [rating, setRating] = useState<LabRating>(run.rating);
  const [saving, setSaving] = useState(false),
    [saved, setSaved] = useState(false),
    [bloom, setBloom] = useState(0);
  const change = (value: LabRating) => {
    setRating(value);
    setSaved(false);
  };
  async function save() {
    setSaving(true);
    try {
      const result = await command({ action: "rate", id: run.id, rating });
      onSaved(result.run!);
      setSaved(true);
      setBloom((value) => value + 1);
    } catch (error) {
      onError(error instanceof Error ? error.message : "Avis non enregistré.");
    } finally {
      setSaving(false);
    }
  }
  const scored = Object.keys(rating.scores).length;
  return (
    <section className={s.review} aria-label="Votre évaluation à l’écoute">
      <Block
        level={3}
        icon={<SourceAudioIcon size={iconSize.md} />}
        title="Ce que vous entendez"
        meta="Aucun accent ni naturel n’est validé automatiquement. Écoutez plusieurs répliques de chaque personne."
      />
      <div className={s.metrics}>
        {labMetrics.map((metric) => (
          <div className={s.metric} key={metric.key}>
            <div className={s.metricText}>
              <span className={`${t.body} ${s.metricName}`}>{metric.label}</span>
              <span className={t.meta}>
                De « {metric.low} » à « {metric.high} »
              </span>
            </div>
            <Rating
              label={metric.label}
              value={rating.scores[metric.key] || 0}
              starTooltip={(score) =>
                `${score}/5 · ${score === 1 ? metric.low : score === 5 ? metric.high : metric.label}`
              }
              onChange={(score) =>
                change({
                  ...rating,
                  scores: { ...rating.scores, [metric.key]: score },
                })
              }
            />
          </div>
        ))}
        <Toggle
          layout="row"
          className={s.accentRow}
          label="J’entends un accent anglais dans le français"
          hint="L’échantillon est alors écarté."
          checked={rating.englishAccent}
          onChange={(event) =>
            change({
              ...rating,
              englishAccent: event.target.checked,
              verdict: event.target.checked ? "reject" : "unreviewed",
            })
          }
        />
      </div>
      <TextArea
        label="Notes d’écoute"
        maxLength={2000}
        rows={3}
        value={rating.notes}
        placeholder="« Parfait » sonne anglais ; la voix de Léa change à sa troisième réplique…"
        onChange={(event) => change({ ...rating, notes: event.target.value })}
      />
      <div className={s.reviewActions}>
        <div className={s.decision} role="group" aria-label="Décision sur cet échantillon">
          <Chip
            icon={<KeepIcon size={iconSize.md} />}
            selected={rating.verdict === "keep"}
            aria-label="Retenir cet échantillon"
            disabled={rating.englishAccent || scored < labMetrics.length}
            onClick={() => change({ ...rating, verdict: "keep" })}
          >
            Retenir
          </Chip>
          <Chip
            icon={<SetAsideIcon size={iconSize.md} />}
            selected={rating.verdict === "reject"}
            aria-label="Écarter cet échantillon"
            onClick={() => change({ ...rating, verdict: "reject" })}
          >
            Écarter
          </Chip>
          {!rating.englishAccent && scored < labMetrics.length && (
            <span className={t.meta}>Notez les quatre critères pour retenir.</span>
          )}
        </div>
        <div className={s.saveArea}>
          {saved && (
            <span role="status" className={`${t.meta} ${s.saved} motion-fade-in`}>
              Avis enregistré
            </span>
          )}
          <span className={s.bloomHost}>
            <ControlButton
              size="row"
              icon={
                saving ? (
                  <LoadingIcon className="spin" size={iconSize.md} />
                ) : saved ? (
                  <ConfirmIcon size={iconSize.md} />
                ) : (
                  <SaveIcon size={iconSize.md} />
                )
              }
              aria-label="Enregistrer l’avis"
              disabled={saving}
              onClick={() => void save()}
            >
              {saved ? "Enregistré" : "Enregistrer l’avis"}
            </ControlButton>
            <TickBloom trigger={bloom} />
          </span>
        </div>
      </div>
    </section>
  );
}

/** A setup command for an engine not ready yet, with a copy button that confirms. */
function SetupCommand({ name, setup }: { name: string; setup: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={s.setup}>
      <code className={s.code}>{setup}</code>
      <ControlButton
        variant="icon"
        size="inline"
        tooltip={copied ? "Commande copiée" : "Copier la commande de préparation"}
        aria-label={`Copier la préparation de ${name}`}
        onClick={() =>
          void navigator.clipboard.writeText(setup).then(() => {
            setCopied(true);
            setTimeout(() => setCopied(false), 1800);
          })
        }
      >
        {copied ? (
          <ConfirmIcon size={iconSize.sm} className="motion-mark" />
        ) : (
          <CopyIcon size={iconSize.sm} />
        )}
      </ControlButton>
    </div>
  );
}

export default function AudioLab() {
  const { confirm, confirmDialog } = useConfirmDialog();
  const [elevenConfig, setElevenConfig] = useState<ElevenLabConfig | null>(
    null,
  );
  // What the last estimate said, which is what a paid trial is confirmed against.
  const [elevenCredits, setElevenCredits] = useState<number | undefined>();
  const markReady = useCallback(
    (config: ElevenLabConfig | null, credits?: number) => {
      setElevenConfig(config);
      setElevenCredits(credits);
    },
    [],
  );
  const [snapshot, setSnapshot] = useState<Snapshot>({
    availability: [],
    runs: [],
  });
  const [scenarioId, setScenarioId] = useState("pronunciation"),
    [profiles, setProfiles] = useState(["edge"]);
  const [order, setOrder] = useState<LabRun["order"]>("speaker"),
    [blind, setBlind] = useState(false);
  const [showPerformance, setShowPerformance] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null),
    [playing, setPlaying] = useState<string | null>(null),
    [time, setTime] = useState(0);
  const [loading, setLoading] = useState(true),
    [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const audio = useRef<{ id: string; element: HTMLAudioElement } | null>(null);
  useEffect(() => {
    const stop = () => {
      audio.current?.element.pause();
      setPlaying(null);
    };
    window.addEventListener("eleven-voice-preview", stop);
    return () => window.removeEventListener("eleven-voice-preview", stop);
  }, []);
  const auditionEnd = useRef<number | null>(null);
  const scenario = labScenarios.find((item) => item.id === scenarioId)!;
  const selected = snapshot.runs.find((run) => run.id === selectedId);
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const scenario = params.get("scenario"),
      sample = params.get("sample");
    if (labScenarios.some((item) => item.id === scenario))
      setScenarioId(scenario!);
    if (sample) setSelectedId(sample);
  }, []);
  const active = snapshot.runs.some(
    (run) => run.status === "running" || run.status === "queued",
  );
  const refresh = useCallback(async (probe = false) => {
    try {
      const response = await fetch(
        `/api/audio-lab${probe ? "?refresh=1" : ""}`,
        { cache: "no-store" },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error || "Chargement impossible.");
      setSnapshot(data);
      setSelectedId((current) =>
        data.runs.some((run: LabRun) => run.id === current)
          ? current
          : data.runs.find(
              (run: LabRun) =>
                run.replacesId === current && run.status === "ready",
            )?.id ||
            data.runs.find((run: LabRun) => run.status === "ready")?.id ||
            null,
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Chargement impossible.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    if (!active) return;
    const interval = setInterval(() => void refresh(), 1500);
    return () => clearInterval(interval);
  }, [active, refresh]);
  useEffect(
    () => () => {
      audio.current?.element.pause();
    },
    [],
  );
  useEffect(() => {
    if (audio.current && audio.current.id !== selectedId) {
      audio.current.element.pause();
      setPlaying(null);
      setTime(0);
    }
  }, [selectedId]);

  function ensureAudio(run: LabRun) {
    if (!run.audio) throw new Error("Cet échantillon n’est pas encore prêt.");
    if (audio.current?.id === run.id) return audio.current.element;
    audio.current?.element.pause();
    const element = new Audio(run.audio.url);
    element.preload = "auto";
    element.ontimeupdate = () => {
      if (audio.current?.element !== element) return;
      setTime(element.currentTime);
      if (
        auditionEnd.current !== null &&
        element.currentTime >= auditionEnd.current
      ) {
        element.pause();
        auditionEnd.current = null;
        setPlaying(null);
      }
    };
    element.onended = () => setPlaying(null);
    element.onerror = () => {
      setError(
        "Cet enregistrement est indisponible. Relancez cet échantillon.",
      );
      setPlaying(null);
    };
    audio.current = { id: run.id, element };
    setTime(0);
    return element;
  }
  async function play(
    run: LabRun,
    segment?: NonNullable<LabRun["audio"]>["segments"][number],
  ) {
    setError("");
    setSelectedId(run.id);
    try {
      const element = ensureAudio(run);
      if (!segment && !element.paused) {
        element.pause();
        setPlaying(null);
        return;
      }
      auditionEnd.current = segment?.end ?? null;
      stopFrenchAudio();
      window.dispatchEvent(new Event("eleven-voice-preview"));
      if (segment) element.currentTime = segment.start;
      await element.play();
      setPlaying(run.id);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Lecture impossible.");
    }
  }
  async function generate() {
    setError("");
    // A paid trial spends credits: the cost is asked first, and the same amount goes to the server.
    const paid = profiles.includes("elevenlabs-v4") && usable("elevenlabs-v4");
    if (paid) {
      const spend = premiumSpend({
        credits: elevenCredits ?? 0,
        subject: "cet essai",
      });
      if (elevenCredits === undefined)
        return setError("Vérifiez d’abord le coût de l’essai de la voix premium.");
      if ("blocked" in spend) return setError(spend.blocked);
      if (!(await confirm(spend.request))) return;
    }
    setBusy(true);
    try {
      for (const profileId of profiles) {
        if (!usable(profileId)) continue;
        if (profileId !== "elevenlabs-v4")
          labCast(
            labProfiles.find((item) => item.id === profileId)!,
            scenario,
          );
        await command({
          action: "generate",
          scenarioId,
          profileId,
          order,
          ...(profileId === "elevenlabs-v4"
            ? { elevenlabs: elevenConfig, confirmedCredits: elevenCredits }
            : {}),
        });
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Génération impossible.",
      );
    } finally {
      await refresh();
      setBusy(false);
    }
  }
  async function mutate(action: "regenerate" | "delete", run: LabRun) {
    setError("");
    // Another paid trial: the same question, with the amount its own estimate gave.
    let confirmedCredits: number | undefined;
    if (action === "regenerate" && run.elevenlabs) {
      const spend = premiumSpend({
        credits: run.elevenlabs.quote.estimatedCredits,
        subject: "ce nouvel essai",
      });
      if ("blocked" in spend) return setError(spend.blocked);
      if (!(await confirm(spend.request))) return;
      confirmedCredits = run.elevenlabs.quote.estimatedCredits;
    }
    setBusy(true);
    try {
      await command({
        action,
        id: run.id,
        ...(confirmedCredits === undefined ? {} : { confirmedCredits }),
      });
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "La demande a échoué.");
    } finally {
      setBusy(false);
    }
  }
  const usable = (id: string) => {
    if (id === "elevenlabs-v4") return !!elevenConfig;
    if (!snapshot.availability.find((item) => item.id === id)?.available)
      return false;
    try {
      labCast(
        labProfiles.find((item) => item.id === id)!,
        scenario,
      );
      return true;
    } catch {
      return false;
    }
  };
  const canGenerate = profiles.some(usable);
  const speakerIndex = (id: string) =>
    Math.max(0, scenario.speakers.findIndex((speaker) => speaker.id === id));
  return (
    <div className={s.lab} data-page="audio-lab">
      <PageWash />
      <ControlLink
        href="/settings?tab=audio"
        variant="quiet"
        icon={<BackIcon size={iconSize.md} />}
        className={s.back}
      >
        Audio et voix
      </ControlLink>
      <header className={`${s.hero} motion-enter`}>
        <h1 className={t.pageTitle}>Trouver des voix qui sonnent juste.</h1>
        <p className={`${t.body} ${s.lead}`}>
          L’atelier d’écoute : le même français, plusieurs moteurs, et votre
          écoute décide.
        </p>
        <p className={`${t.meta} ${s.notice}`}>
          <SourceAudioIcon size={iconSize.md} aria-hidden="true" />
          Essais séparés de vos activités. Les voix Edge restent le réglage par
          défaut, et aucun échantillon ne change les voix de vos séances.
        </p>
      </header>
      {error && (
        <p className={`${t.meta} ${s.error} motion-fade-in`} role="alert">
          <WarningIcon size={iconSize.md} aria-hidden="true" />
          {error}
        </p>
      )}
      <ElevenLabsLab scenario={scenario} onReady={markReady} />
      <Surface
        as="section"
        material="panel"
        padding="none"
        className={`${s.panel} motion-enter`}
        style={{ "--motion-order": 1 } as CSSProperties}
        aria-label="Configuration des essais"
      >
        <div className={s.part}>
          <Block
            icon={<ConversationIcon size={iconSize.lg} />}
            title="Un scénario commun"
            meta="Étape 1 · le texte que chaque moteur lit, à l’identique"
          />
          <div className={s.scenarios} role="group" aria-label="Scénario">
            <SelectionGlide watch={scenarioId} />
            {labScenarios.map((item, index) => {
              const Icon = SCENARIO_ICONS[item.id] || DialogueIcon;
              const chosen = scenarioId === item.id;
              return (
                <SurfaceButton
                  key={item.id}
                  aria-pressed={chosen}
                  className={`${s.tile} motion-enter`}
                  style={{ "--motion-order": index } as CSSProperties}
                  onClick={() => setScenarioId(item.id)}
                >
                  <span className={s.tileIcon} aria-hidden="true">
                    <Icon size={iconSize.lg} />
                  </span>
                  <span className={s.tileText}>
                    <span className={`${t.body} ${s.tileTitle}`}>{item.title}</span>
                    <span className={t.meta}>{item.description}</span>
                  </span>
                  {chosen && (
                    <SelectedIcon
                      size={iconSize.md}
                      className={`${s.tileTick} motion-mark`}
                      aria-hidden="true"
                    />
                  )}
                </SurfaceButton>
              );
            })}
          </div>
          <div className={s.method}>
            <span className={t.label}>Ordre de préparation</span>
            <Tabs
              label="Ordre de préparation"
              size="row"
              value={order}
              onChange={setOrder}
              items={[
                {
                  id: "speaker",
                  label: "Par personne",
                  icon: <BySpeakerIcon size={iconSize.md} />,
                  ariaLabel: "Toutes les répliques d’une personne, puis la suivante",
                },
                {
                  id: "dialogue",
                  label: "Ordre du dialogue",
                  icon: <DialogueIcon size={iconSize.md} />,
                  ariaLabel: "Les répliques dans l’ordre du dialogue",
                },
              ]}
            />
            <span className={`${t.meta} ${s.methodNote}`}>
              {order === "speaker"
                ? "Par personne, puis assemblage dans l’ordre du dialogue."
                : "Dans l’ordre des échanges."}{" "}
              La voix choisie reste fixe ; l’ordre seul ne garantit pas
              l’identité.
            </span>
          </div>
          {scenario.scene && (
            <p className={`${t.meta} ${s.scene}`}>
              <span className={s.sceneName}>La scène</span>{" "}
              {scenario.scene.setting} {scenario.scene.delivery}
            </p>
          )}
          {scenario.scene?.performance && (
            <div className={s.performanceHead}>
              <span className={t.label}>
                Intentions et continuité des personnages
              </span>
              <ControlButton
                size="row"
                variant="quiet"
                icon={<PerformanceIcon size={iconSize.md} />}
                tooltip={
                  showPerformance
                    ? "Masquer le plan d’interprétation"
                    : "Afficher le plan d’interprétation"
                }
                aria-label="Afficher le plan d’interprétation"
                aria-pressed={showPerformance}
                onClick={() => setShowPerformance((value) => !value)}
              >
                Plan d’interprétation
              </ControlButton>
            </div>
          )}
          <div
            className={s.script}
            role="region"
            aria-label="Texte commun aux moteurs"
            tabIndex={0}
          >
            {scenario.turns.map((turn, i) => (
              <p key={i} className={s.line} data-speaker={speakerIndex(turn.speakerId) % 3}>
                <span className={s.speaker}>
                  {
                    scenario.speakers.find((item) => item.id === turn.speakerId)!
                      .name
                  }
                </span>
                <span className={s.lineText}>
                  {turn.text}
                  {showPerformance &&
                    scenario.scene?.performance &&
                    (() => {
                      const plan = labPerformanceAt(scenario, i)!;
                      return (
                        <span className={`${s.cue} motion-unfold`}>
                          <span className={s.cueState}>{plan.state}</span>
                          <span>{turn.purpose}</span>
                          <span>{plan.delivery}</span>
                          {plan.cue && (
                            <span>
                              {plan.cue.delivery} {plan.cue.reason}
                            </span>
                          )}
                          {turn.phrasing
                            ?.filter((unit) => unit.pauseMs > 0)
                            .map((unit, unitIndex) => (
                              <span key={unitIndex}>
                                Pause prévue : {unit.pauseMs} ms · {unit.reason}
                              </span>
                            ))}
                        </span>
                      );
                    })()}
                </span>
              </p>
            ))}
          </div>
        </div>
        <div className={s.part}>
          <Block
            icon={<VoiceIcon size={iconSize.lg} />}
            title="Choisissez vos comparaisons"
            meta="Étape 2 · les moteurs qui liront ce texte"
            actions={
              <ControlButton
                variant="icon"
                tooltip="Actualiser les moteurs disponibles"
                onClick={() => void refresh(true)}
              >
                <RefreshIcon size={iconSize.md} />
              </ControlButton>
            }
          />
          {loading && <LoadingRow>Vérification des moteurs installés…</LoadingRow>}
          <div className={s.engines}>
            {labProfiles.map((profile, index) => {
              const capability = snapshot.availability.find(
                  (item) => item.id === profile.id,
                ),
                enabled = usable(profile.id),
                chosen = profiles.includes(profile.id) && enabled;
              let reason =
                profile.id === "elevenlabs-v4"
                  ? "Connectez et estimez cet essai dans le panneau ElevenLabs"
                  : capability?.reason || "Vérification en cours";
              if (
                profile.id !== "elevenlabs-v4" &&
                capability?.available &&
                !enabled
              )
                reason = "Pas assez de voix distinctes pour ce scénario";
              reason = reason.replace(/^Runtime disponible/, "Moteur installé");
              const Icon = engineIcon(profile.id);
              return (
                <div
                  className={`${s.engine} motion-enter`}
                  style={{ "--motion-order": index } as CSSProperties}
                  data-chosen={chosen || undefined}
                  data-ready={enabled || undefined}
                  key={profile.id}
                >
                  <SurfaceButton
                    disabled={!enabled}
                    role="checkbox"
                    aria-checked={chosen}
                    aria-label={profile.name}
                    className={s.engineButton}
                    onClick={() =>
                      setProfiles((current) =>
                        current.includes(profile.id)
                          ? current.filter((id) => id !== profile.id)
                          : [...current, profile.id],
                      )
                    }
                  >
                    <span className={s.engineHead}>
                      <span className={s.tileIcon} aria-hidden="true">
                        <Icon size={iconSize.md} />
                      </span>
                      <span className={`${t.body} ${s.engineName}`}>{profile.name}</span>
                      <span className={s.check} aria-hidden="true">
                        {chosen && <ConfirmIcon size={iconSize.sm} className="motion-mark" />}
                      </span>
                    </span>
                    <span className={t.meta}>{profile.description}</span>
                    <span className={`${t.meta} ${s.availability}`}>
                      {profile.experimental ? "À évaluer · " : ""}
                      {enabled ? "Disponible" : reason}
                    </span>
                  </SurfaceButton>
                  {!enabled && profile.setup && (
                    <SetupCommand name={profile.name} setup={profile.setup} />
                  )}
                </div>
              );
            })}
          </div>
          <div className={s.launch}>
            <p className={t.meta}>
              Débit régulier, intentions liées à la scène, aucun effet ni fond
              sonore. Les hésitations sont uniquement celles du texte.
            </p>
            <ControlButton
              variant="primary"
              size="comfortable"
              icon={
                busy ? (
                  <LoadingIcon className="spin" size={iconSize.md} />
                ) : (
                  <AudioFileIcon size={iconSize.md} />
                )
              }
              tooltip="Préparer un échantillon par moteur choisi"
              aria-label="Préparer les échantillons sélectionnés"
              disabled={busy || !canGenerate}
              onClick={() => void generate()}
            >
              Préparer les échantillons
            </ControlButton>
          </div>
        </div>
      </Surface>
      <Surface
        as="section"
        material="panel"
        padding="none"
        className={`${s.panel} motion-enter`}
        style={{ "--motion-order": 2 } as CSSProperties}
        aria-label="Comparaison des enregistrements"
      >
        <div className={s.part}>
          <Block
            icon={<ListenIcon size={iconSize.lg} />}
            title="Vos échantillons"
            meta={`Étape 3 · ${snapshot.runs.length} enregistrement${snapshot.runs.length !== 1 ? "s" : ""} de test, conservés après un rafraîchissement`}
            actions={
              <ControlButton
                variant="icon"
                tooltip={
                  blind
                    ? "Afficher les noms des moteurs"
                    : "Masquer les noms pour comparer à l’aveugle"
                }
                aria-label="Comparer à l’aveugle"
                aria-pressed={blind}
                onClick={() => setBlind((value) => !value)}
              >
                {blind ? <ConcealIcon size={iconSize.md} /> : <RevealIcon size={iconSize.md} />}
              </ControlButton>
            }
          />
          {!snapshot.runs.length && (
            <div className={`${s.empty} motion-fade-in`}>
              <ListenIcon size={iconSize.xl} aria-hidden="true" />
              <p className={t.meta}>Préparez un premier échantillon pour commencer l’écoute.</p>
            </div>
          )}
          {!!snapshot.runs.length && (
            <div className={s.runs}>
              {snapshot.runs.map((run, index) => {
                const isPlaying = playing === run.id;
                return (
                  <article
                    className={`${s.run} motion-enter`}
                    style={{ "--motion-order": index } as CSSProperties}
                    data-selected={run.id === selectedId || undefined}
                    data-verdict={run.rating.verdict}
                    key={run.id}
                    aria-label={blind ? `Échantillon ${index + 1}` : run.profile.name}
                  >
                    <SurfaceButton
                      className={s.runSelect}
                      aria-current={run.id === selectedId ? "true" : undefined}
                      onClick={() => {
                        setSelectedId(run.id);
                        setTime(
                          audio.current?.id === run.id
                            ? audio.current.element.currentTime
                            : 0,
                        );
                      }}
                    >
                      <span className={s.sampleNumber} aria-hidden="true">
                        {isPlaying ? <SoundBars /> : String(index + 1).padStart(2, "0")}
                      </span>
                      <span className={s.runText}>
                        <span className={`${t.body} ${s.runName}`}>
                          {blind ? `Échantillon ${index + 1}` : run.profile.name}
                        </span>
                        <span className={t.meta}>
                          {run.scenario.title} ·{" "}
                          {run.order === "speaker"
                            ? "par personne"
                            : "ordre du dialogue"}
                          {run.status === "ready" &&
                            ` · ${clockTime(run.audio!.duration)} · ${run.generationSeconds?.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s de préparation`}
                        </span>
                        {run.elevenlabs && !blind && (
                          <span className={t.meta}>
                            {run.elevenlabs.chargedCredits !== undefined
                              ? `${run.elevenlabs.chargedCredits} crédits facturés`
                              : `≈ ${run.elevenlabs.quote.estimatedCredits} crédits estimés`}
                            {run.elevenlabs.balanceAfter !== undefined
                              ? ` · ${run.elevenlabs.balanceAfter.toLocaleString("fr-FR")} restants`
                              : ""}
                          </span>
                        )}
                        {run.status === "ready" &&
                          run.pacing?.some((item) => item.review) && (
                            <span role="note" className={`${t.meta} ${s.pace}`}>
                              Rythme à vérifier à l’écoute · passages :{" "}
                              {Array.from(
                                new Set(
                                  run.pacing
                                    .filter((item) => item.review)
                                    .map((item) => item.turnIndex + 1),
                                ),
                              ).join(", ")}
                            </span>
                          )}
                      </span>
                      {run.status === "ready" && (
                        <span className={s.verdict}>
                          {run.rating.verdict === "keep" ? (
                            <>
                              <KeepIcon size={iconSize.sm} aria-hidden="true" /> À retenir
                            </>
                          ) : run.rating.verdict === "reject" ? (
                            <>
                              <SetAsideIcon size={iconSize.sm} aria-hidden="true" /> Écarté
                            </>
                          ) : (
                            "Avis à donner"
                          )}
                        </span>
                      )}
                    </SurfaceButton>
                    {run.status === "running" || run.status === "queued" ? (
                      <div className={s.runProgress} role="status">
                        <span className={`${t.meta} ${s.progressLine}`}>
                          <span>
                            {run.progress.stage}
                            {run.progress.speaker ? ` · ${run.progress.speaker}` : ""}
                          </span>
                          <span className={s.progressCount}>
                            {run.progress.completed}/{run.progress.total}
                          </span>
                        </span>
                        <ProgressBar
                          value={run.progress.completed}
                          max={run.progress.total}
                          label="Passages préparés"
                          colour="var(--lab-accent)"
                        />
                        <span className={t.meta}>
                          {run.progress.device ||
                            "Le moteur sera indiqué pendant la génération"}
                        </span>
                      </div>
                    ) : (
                      <ControlGroup
                        className={s.runActions}
                        aria-label={`Actions de l’échantillon ${index + 1}`}
                      >
                        {run.status === "ready" && (
                          <ControlButton
                            variant="icon"
                            tooltip={isPlaying ? "Mettre en pause" : "Écouter cet échantillon"}
                            aria-label={`Écouter l’échantillon ${index + 1}`}
                            aria-pressed={isPlaying}
                            onClick={() => void play(run)}
                          >
                            {isPlaying ? (
                              <PauseIcon size={iconSize.md} fill="currentColor" />
                            ) : (
                              <PlayIcon size={iconSize.md} fill="currentColor" />
                            )}
                          </ControlButton>
                        )}
                        <ControlButton
                          variant="icon"
                          tooltip={
                            run.elevenlabs
                              ? `Nouvel essai payant · ≈ ${run.elevenlabs.quote.estimatedCredits} crédits · les deux versions sont conservées`
                              : "Régénérer : remplacer l’ancien essai après réussite"
                          }
                          aria-label={`Régénérer l’échantillon ${index + 1}`}
                          disabled={busy}
                          onClick={() => void mutate("regenerate", run)}
                        >
                          <RefreshIcon size={iconSize.md} />
                        </ControlButton>
                        <ControlButton
                          variant="icon"
                          danger
                          tooltip="Supprimer cet essai et son audio de test"
                          aria-label={`Supprimer l’échantillon ${index + 1}`}
                          disabled={busy}
                          onClick={() => void mutate("delete", run)}
                        >
                          <DeleteIcon size={iconSize.md} />
                        </ControlButton>
                      </ControlGroup>
                    )}
                    {run.error && (
                      <p className={`${t.meta} ${s.runError}`}>
                        <WarningIcon size={iconSize.sm} aria-hidden="true" />
                        {run.error}
                      </p>
                    )}
                  </article>
                );
              })}
            </div>
          )}
        </div>
        {selected?.status === "ready" && selected.audio && (
          <div className={`${s.part} ${s.listening}`} key={selected.id}>
            <Block
              icon={<ListenIcon size={iconSize.lg} />}
              title={blind ? "Échantillon sélectionné" : selected.profile.name}
              meta="À l’écoute"
            />
            {!blind && (
              <ul className={s.cast} aria-label="Distribution">
                {selected.scenario.speakers.map((speaker, i) => (
                  <li key={speaker.id} className={s.castItem} data-speaker={i % 3}>
                    <span className={s.speaker}>{speaker.name}</span>
                    <span className={t.meta}>{selected.cast[speaker.id].name}</span>
                  </li>
                ))}
              </ul>
            )}
            <AudioTransport
              className={s.transport}
              layout="centred"
              playing={playing === selected.id}
              time={Math.min(time, selected.audio.duration)}
              duration={selected.audio.duration}
              playLabel="Écouter l’échantillon sélectionné"
              pauseLabel="Pause de l’échantillon"
              onToggle={() => void play(selected)}
              onSeek={(value) => {
                ensureAudio(selected).currentTime = value;
                setTime(value);
              }}
              before={
                <ControlButton
                  variant="icon"
                  size="row"
                  tooltip="Revenir au début"
                  onClick={() => {
                    ensureAudio(selected).currentTime = 0;
                    setTime(0);
                  }}
                >
                  <RestartIcon size={iconSize.md} />
                </ControlButton>
              }
            />
            <div
              className={s.transcript}
              role="region"
              aria-label="Transcription de l’échantillon"
              tabIndex={0}
            >
              {selected.scenario.turns.map((turn, i) => {
                const segment = selected.audio!.segments[i],
                  current = time >= segment.start && time < segment.end;
                const who = selected.scenario.speakers.findIndex(
                  (speaker) => speaker.id === turn.speakerId,
                );
                return (
                  <div
                    key={i}
                    className={s.turn}
                    data-speaker={Math.max(0, who) % 3}
                    data-current={current || undefined}
                    aria-current={current ? "true" : undefined}
                  >
                    <span className={s.turnWho}>
                      <span className={s.speaker}>
                        {selected.scenario.speakers[Math.max(0, who)].name}
                      </span>
                      <span className={t.meta}>{clockTime(segment.start)}</span>
                    </span>
                    <span className={`${t.body} ${s.turnText}`}>{turn.text}</span>
                    <ControlButton
                      variant="icon"
                      size="inline"
                      tooltip="Écouter cette réplique"
                      aria-label={`Écouter la réplique ${i + 1}`}
                      onClick={() => void play(selected, segment)}
                    >
                      {current && playing === selected.id ? (
                        <SoundBars />
                      ) : (
                        <PlayIcon size={iconSize.sm} />
                      )}
                    </ControlButton>
                  </div>
                );
              })}
            </div>
            <ListeningReview
              key={selected.id}
              run={selected}
              onError={setError}
              onSaved={(updated) =>
                setSnapshot((current) => ({
                  ...current,
                  runs: current.runs.map((run) =>
                    run.id === updated.id ? updated : run,
                  ),
                }))
              }
            />
          </div>
        )}
      </Surface>
      {confirmDialog}
    </div>
  );
}
