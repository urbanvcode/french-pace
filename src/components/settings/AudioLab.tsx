"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  AudioLines,
  Check,
  CheckCircle2,
  ChevronRight,
  Copy,
  Cpu,
  Eye,
  EyeOff,
  FlaskConical,
  Headphones,
  LoaderCircle,
  MessageCircle,
  Pause,
  Play,
  RefreshCw,
  Save,
  Shuffle,
  SkipBack,
  SkipForward,
  Sparkles,
  Star,
  ThumbsDown,
  ThumbsUp,
  Trash2,
  Volume2,
} from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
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
import s from "./AudioLab.module.css";
import ElevenLabsLab from "./ElevenLabsLab";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import { premiumSpend } from "@/lib/audio/premium-flow";
import type { ElevenLabConfig } from "@/lib/audio-lab-elevenlabs";

type Snapshot = { availability: LabAvailability[]; runs: LabRun[] };
const clock = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(Math.floor(seconds % 60)).padStart(2, "0")}`;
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
    [saved, setSaved] = useState(false);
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
    } catch (error) {
      onError(error instanceof Error ? error.message : "Avis non enregistré.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <section className={s.review} aria-label="Votre évaluation à l’écoute">
      <div className={s.sectionHeading}>
        <div>
          <span className={s.eyebrow}>VOTRE ÉCOUTE COMPTE</span>
          <h2>Ce que vous entendez</h2>
        </div>
        <Headphones size={26} />
      </div>
      <p>
        Aucun accent ni naturel n’est validé automatiquement. Écoutez plusieurs
        répliques de chaque personne.
      </p>
      {labMetrics.map((metric) => (
        <div className={s.metric} key={metric.key}>
          <div>
            <strong>{metric.label}</strong>
            <small>
              {metric.low} → {metric.high}
            </small>
          </div>
          <div className={s.stars} role="group" aria-label={metric.label}>
            {[1, 2, 3, 4, 5].map((score) => (
              <TooltipButton
                key={score}
                tooltip={`${score}/5 · ${score === 1 ? metric.low : score === 5 ? metric.high : metric.label}`}
                aria-label={`${metric.label} : ${score} sur 5`}
                aria-pressed={rating.scores[metric.key] === score}
                className={s.star}
                onClick={() =>
                  change({
                    ...rating,
                    scores: { ...rating.scores, [metric.key]: score },
                  })
                }
              >
                <Star
                  size={21}
                  fill={
                    (rating.scores[metric.key] || 0) >= score
                      ? "currentColor"
                      : "none"
                  }
                />
              </TooltipButton>
            ))}
          </div>
        </div>
      ))}
      <label className={s.accentFlag}>
        <input
          type="checkbox"
          checked={rating.englishAccent}
          onChange={(event) =>
            change({
              ...rating,
              englishAccent: event.target.checked,
              verdict: event.target.checked ? "reject" : "unreviewed",
            })
          }
        />
        <span>J’entends un accent anglais dans le français</span>
      </label>
      <label className={s.notes}>
        Notes d’écoute
        <textarea
          maxLength={2000}
          rows={3}
          value={rating.notes}
          placeholder="Parfait sonne anglais ; la voix de Léa change à sa troisième réplique…"
          onChange={(event) => change({ ...rating, notes: event.target.value })}
        />
      </label>
      <div className={s.reviewActions}>
        <div
          className={s.iconRow}
          role="group"
          aria-label="Décision sur cet échantillon"
        >
          <TooltipButton
            tooltip="Retenir pour la comparaison"
            aria-label="Retenir cet échantillon"
            disabled={
              rating.englishAccent || Object.keys(rating.scores).length < 4
            }
            aria-pressed={rating.verdict === "keep"}
            className={`${s.icon} ${rating.verdict === "keep" ? s.chosen : ""}`}
            onClick={() => change({ ...rating, verdict: "keep" })}
          >
            <ThumbsUp size={20} />
          </TooltipButton>
          <TooltipButton
            tooltip="Écarter cet échantillon"
            aria-label="Écarter cet échantillon"
            aria-pressed={rating.verdict === "reject"}
            className={`${s.icon} ${rating.verdict === "reject" ? s.rejected : ""}`}
            onClick={() => change({ ...rating, verdict: "reject" })}
          >
            <ThumbsDown size={20} />
          </TooltipButton>
          <small>
            {rating.verdict === "keep"
              ? "À retenir"
              : rating.verdict === "reject"
                ? "À écarter"
                : "À évaluer"}
          </small>
        </div>
        <div className={s.iconRow}>
          {saved && <small role="status">Avis enregistré</small>}
          <TooltipButton
            tooltip="Enregistrer l’avis"
            aria-label="Enregistrer l’avis"
            className={`${s.icon} ${s.primary}`}
            disabled={saving}
            onClick={() => void save()}
          >
            {saving ? (
              <LoaderCircle className={s.spinning} size={20} />
            ) : (
              <Save size={20} />
            )}
          </TooltipButton>
        </div>
      </div>
    </section>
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
  return (
    <div className={s.lab}>
      <Link href="/settings?tab=audio" className={s.back}>
        <ArrowLeft size={16} />
        Audio et voix
      </Link>
      <header className={s.hero}>
        <div className={s.heroIcon}>
          <AudioLines size={36} />
        </div>
        <div>
          <span className={s.eyebrow}>ATELIER D’ÉCOUTE</span>
          <h1>Trouver des voix qui sonnent juste.</h1>
          <p>Le même français. Plusieurs moteurs. Votre écoute décide.</p>
        </div>
        <FlaskConical className={s.heroDrawing} size={112} strokeWidth={0.8} />
      </header>
      <div className={s.notice}>
        <Headphones size={20} />
        <span>
          Essais séparés de vos activités. Les voix Edge restent le réglage par
          défaut. Aucun échantillon ne modifie les voix de vos séances.
        </span>
      </div>
      {error && (
        <div className={s.error} role="alert">
          {error}
        </div>
      )}
      <ElevenLabsLab scenario={scenario} onReady={markReady} />
      <section className={s.section} aria-label="Configuration des essais">
        <div className={s.sectionHeading}>
          <div>
            <span className={s.eyebrow}>01 · LE TEXTE</span>
            <h2>Un scénario commun</h2>
          </div>
          <MessageCircle size={24} />
        </div>
        <div className={s.scenarios}>
          {labScenarios.map((item) => (
            <button
              type="button"
              key={item.id}
              aria-pressed={scenarioId === item.id}
              className={`${s.scenario} ${scenarioId === item.id ? s.chosen : ""}`}
              onClick={() => setScenarioId(item.id)}
            >
              <AudioLines size={23} />
              <strong>{item.title}</strong>
              <small>{item.description}</small>
              {scenarioId === item.id && (
                <Check size={17} className={s.corner} />
              )}
            </button>
          ))}
        </div>
        <div className={s.method}>
          <span>Ordre de préparation</span>
          <div
            className={s.iconRow}
            role="group"
            aria-label="Ordre de préparation"
          >
            {(
              [
                {
                  id: "speaker",
                  label:
                    "Toutes les répliques d’une personne, puis la suivante",
                  Icon: Headphones,
                },
                {
                  id: "dialogue",
                  label: "Les répliques dans l’ordre du dialogue",
                  Icon: Shuffle,
                },
              ] as const
            ).map(({ id, label, Icon }) => (
              <TooltipButton
                key={id}
                tooltip={label}
                aria-label={label}
                aria-pressed={order === id}
                className={`${s.icon} ${order === id ? s.chosen : ""}`}
                onClick={() => setOrder(id)}
              >
                <Icon size={21} />
              </TooltipButton>
            ))}
          </div>
          <small>
            {order === "speaker"
              ? "Par personne, puis assemblage dans l’ordre du dialogue."
              : "Dans l’ordre des échanges."}{" "}
            Le choix de la voix reste fixe ; l’ordre seul ne garantit pas
            l’identité.
          </small>
        </div>
        {scenario.scene && (
          <p className={s.scene}>
            <strong>La scène</strong> {scenario.scene.setting}{" "}
            {scenario.scene.delivery}
          </p>
        )}
        {scenario.scene?.performance && (
          <div className={s.performanceHeading}>
            <span>Intentions et continuité des personnages</span>
            <TooltipButton
              tooltip={
                showPerformance
                  ? "Masquer le plan d’interprétation"
                  : "Afficher le plan d’interprétation"
              }
              aria-label="Afficher le plan d’interprétation"
              aria-pressed={showPerformance}
              className={`${s.icon} ${showPerformance ? s.chosen : ""}`}
              onClick={() => setShowPerformance((value) => !value)}
            >
              <FlaskConical size={20} />
            </TooltipButton>
          </div>
        )}
        <div className={s.script} aria-label="Texte commun aux moteurs">
          {scenario.turns.map((turn, i) => (
            <p key={i}>
              <strong>
                {
                  scenario.speakers.find((item) => item.id === turn.speakerId)!
                    .name
                }
              </strong>
              <span>
                {turn.text}
                {showPerformance &&
                  scenario.scene?.performance &&
                  (() => {
                    const plan = labPerformanceAt(scenario, i)!;
                    return (
                      <small className={s.performanceCue}>
                        <b>{plan.state}</b>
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
                      </small>
                    );
                  })()}
              </span>
            </p>
          ))}
        </div>
        <div className={s.sectionHeading}>
          <div>
            <span className={s.eyebrow}>02 · LES MOTEURS</span>
            <h2>Choisissez vos comparaisons</h2>
          </div>
          <TooltipButton
            tooltip="Actualiser les moteurs disponibles"
            aria-label="Actualiser les moteurs disponibles"
            className={s.icon}
            onClick={() => void refresh(true)}
          >
            <RefreshCw size={18} />
          </TooltipButton>
        </div>
        {loading && <p role="status">Vérification des runtimes…</p>}
        <div className={s.engines}>
          {labProfiles.map((profile) => {
            const capability = snapshot.availability.find(
                (item) => item.id === profile.id,
              ),
              enabled = usable(profile.id),
              chosen = profiles.includes(profile.id);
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
            return (
              <div className={s.engineWrap} key={profile.id}>
                <button
                  type="button"
                  disabled={!enabled}
                  role="checkbox"
                  aria-checked={chosen && enabled}
                  aria-label={profile.name}
                  className={`${s.engine} ${chosen && enabled ? s.chosen : ""}`}
                  onClick={() =>
                    setProfiles((current) =>
                      current.includes(profile.id)
                        ? current.filter((id) => id !== profile.id)
                        : [...current, profile.id],
                    )
                  }
                >
                  <div className={s.engineTitle}>
                    <Cpu size={21} />
                    <strong>{profile.name}</strong>
                    {chosen && enabled && <CheckCircle2 size={18} />}
                  </div>
                  <small>{profile.description}</small>
                  <span className={s.availability}>
                    {profile.experimental ? "À évaluer · " : ""}
                    {enabled ? "Disponible" : reason}
                  </span>
                </button>
                {!enabled && profile.setup && (
                  <div className={s.setup}>
                    <code>{profile.setup}</code>
                    <TooltipButton
                      tooltip="Copier la commande de préparation"
                      aria-label={`Copier la préparation de ${profile.name}`}
                      className={s.mini}
                      onClick={() =>
                        void navigator.clipboard.writeText(profile.setup!)
                      }
                    >
                      <Copy size={15} />
                    </TooltipButton>
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <div className={s.launch}>
          <p>
            Débit régulier, intentions liées à la scène, aucun effet ni fond
            sonore. Les hésitations sont uniquement celles du texte.
          </p>
          <TooltipButton
            tooltip="Préparer les échantillons sélectionnés"
            aria-label="Préparer les échantillons sélectionnés"
            className={`${s.icon} ${s.primary} ${s.launchButton}`}
            disabled={busy || !canGenerate}
            onClick={() => void generate()}
          >
            {busy ? (
              <LoaderCircle className={s.spinning} size={25} />
            ) : (
              <Sparkles size={25} />
            )}
          </TooltipButton>
        </div>
      </section>
      <section
        className={s.section}
        aria-label="Comparaison des enregistrements"
      >
        <div className={s.sectionHeading}>
          <div>
            <span className={s.eyebrow}>03 · COMPARER</span>
            <h2>Vos échantillons</h2>
            <p>
              {snapshot.runs.length} enregistrement
              {snapshot.runs.length !== 1 ? "s" : ""} de test · conservés après
              un rafraîchissement
            </p>
          </div>
          <TooltipButton
            tooltip={
              blind
                ? "Afficher les noms des moteurs"
                : "Masquer les noms pour comparer à l’aveugle"
            }
            aria-label="Comparer à l’aveugle"
            aria-pressed={blind}
            className={`${s.icon} ${blind ? s.chosen : ""}`}
            onClick={() => setBlind((value) => !value)}
          >
            {blind ? <EyeOff size={21} /> : <Eye size={21} />}
          </TooltipButton>
        </div>
        {!snapshot.runs.length && (
          <div className={s.empty}>
            <Headphones size={38} />
            <p>Préparez un premier échantillon pour commencer l’écoute.</p>
          </div>
        )}
        <div className={s.runs}>
          {snapshot.runs.map((run, index) => (
            <article
              className={`${s.run} ${run.id === selectedId ? s.selectedRun : ""}`}
              key={run.id}
              aria-label={blind ? `Échantillon ${index + 1}` : run.profile.name}
            >
              <button
                type="button"
                className={s.runSelect}
                onClick={() => {
                  setSelectedId(run.id);
                  setTime(
                    audio.current?.id === run.id
                      ? audio.current.element.currentTime
                      : 0,
                  );
                }}
              >
                <span className={s.sampleNumber}>
                  {String(index + 1).padStart(2, "0")}
                </span>
                <div>
                  <strong>
                    {blind ? `Échantillon ${index + 1}` : run.profile.name}
                  </strong>
                  <small>
                    {run.scenario.title} ·{" "}
                    {run.order === "speaker"
                      ? "par personne"
                      : "ordre du dialogue"}
                  </small>
                  {run.status === "ready" && (
                    <small>
                      {clock(run.audio!.duration)} ·{" "}
                      {run.generationSeconds?.toFixed(1)} s de préparation ·{" "}
                      {run.rating.verdict === "keep"
                        ? "à retenir"
                        : run.rating.verdict === "reject"
                          ? "écarté"
                          : "avis à donner"}
                    </small>
                  )}
                  {run.elevenlabs && !blind && (
                    <small>
                      {run.elevenlabs.chargedCredits !== undefined
                        ? `${run.elevenlabs.chargedCredits} crédits facturés`
                        : `≈ ${run.elevenlabs.quote.estimatedCredits} crédits estimés`}
                      {run.elevenlabs.balanceAfter !== undefined
                        ? ` · ${run.elevenlabs.balanceAfter.toLocaleString("fr-FR")} restants`
                        : ""}
                    </small>
                  )}
                  {run.status === "ready" &&
                    run.pacing?.some((item) => item.review) && (
                      <small role="note">
                        Rythme à vérifier à l’écoute · passages :{" "}
                        {Array.from(
                          new Set(
                            run.pacing
                              .filter((item) => item.review)
                              .map((item) => item.turnIndex + 1),
                          ),
                        ).join(", ")}
                      </small>
                    )}
                </div>
                <ChevronRight size={17} />
              </button>
              {run.status === "running" || run.status === "queued" ? (
                <div className={s.runProgress} role="status">
                  <div>
                    <span>
                      {run.progress.stage}
                      {run.progress.speaker ? ` · ${run.progress.speaker}` : ""}
                    </span>
                    <strong>
                      {run.progress.completed}/{run.progress.total}
                    </strong>
                  </div>
                  <progress
                    value={run.progress.completed}
                    max={run.progress.total}
                    aria-label="Passages préparés"
                  />
                  <small>
                    {run.progress.device ||
                      "Le moteur sera indiqué pendant la génération"}
                  </small>
                </div>
              ) : (
                <div className={s.runActions}>
                  {run.status === "ready" && (
                    <TooltipButton
                      tooltip="Écouter cet échantillon"
                      aria-label={`Écouter l’échantillon ${index + 1}`}
                      className={`${s.icon} ${s.primary}`}
                      onClick={() => void play(run)}
                    >
                      {playing === run.id ? (
                        <Pause size={19} />
                      ) : (
                        <Play size={19} />
                      )}
                    </TooltipButton>
                  )}
                  <TooltipButton
                    tooltip={
                      run.elevenlabs
                        ? `Nouvel essai payant · ≈ ${run.elevenlabs.quote.estimatedCredits} crédits · les deux versions sont conservées`
                        : "Régénérer : remplacer l’ancien essai après réussite"
                    }
                    aria-label={`Régénérer l’échantillon ${index + 1}`}
                    className={s.icon}
                    disabled={busy}
                    onClick={() => void mutate("regenerate", run)}
                  >
                    <RefreshCw size={18} />
                  </TooltipButton>
                  <TooltipButton
                    tooltip="Supprimer cet essai et son audio de test"
                    aria-label={`Supprimer l’échantillon ${index + 1}`}
                    className={s.icon}
                    disabled={busy}
                    onClick={() => void mutate("delete", run)}
                  >
                    <Trash2 size={18} />
                  </TooltipButton>
                </div>
              )}
              {run.error && <p className={s.error}>{run.error}</p>}
            </article>
          ))}
        </div>
        {selected?.status === "ready" && selected.audio && (
          <div className={s.listening}>
            <div className={s.sectionHeading}>
              <div>
                <span className={s.eyebrow}>À L’ÉCOUTE</span>
                <h2>
                  {blind ? "Échantillon sélectionné" : selected.profile.name}
                </h2>
              </div>
              <Volume2 size={26} />
            </div>
            {!blind && (
              <div className={s.cast}>
                {selected.scenario.speakers.map((speaker) => (
                  <span key={speaker.id}>
                    <strong>{speaker.name}</strong>
                    {selected.cast[speaker.id].name}
                  </span>
                ))}
              </div>
            )}
            <div className={s.player}>
              <div className={s.iconRow}>
                <TooltipButton
                  tooltip="Revenir au début"
                  aria-label="Revenir au début"
                  className={s.icon}
                  onClick={() => {
                    ensureAudio(selected).currentTime = 0;
                    setTime(0);
                  }}
                >
                  <SkipBack size={20} />
                </TooltipButton>
                <TooltipButton
                  tooltip={playing === selected.id ? "Pause" : "Écouter"}
                  aria-label={
                    playing === selected.id
                      ? "Pause de l’échantillon"
                      : "Écouter l’échantillon sélectionné"
                  }
                  className={`${s.icon} ${s.primary} ${s.bigPlay}`}
                  onClick={() => void play(selected)}
                >
                  {playing === selected.id ? (
                    <Pause size={27} />
                  ) : (
                    <Play size={27} />
                  )}
                </TooltipButton>
                <TooltipButton
                  tooltip="Avancer de cinq secondes"
                  aria-label="Avancer de cinq secondes"
                  className={s.icon}
                  onClick={() => {
                    const element = ensureAudio(selected);
                    element.currentTime = Math.min(
                      selected.audio!.duration,
                      element.currentTime + 5,
                    );
                    setTime(element.currentTime);
                  }}
                >
                  <SkipForward size={20} />
                </TooltipButton>
              </div>
              <input
                type="range"
                aria-label="Position dans l’échantillon"
                min={0}
                max={selected.audio.duration}
                step={0.1}
                value={Math.min(time, selected.audio.duration)}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  ensureAudio(selected).currentTime = value;
                  setTime(value);
                }}
              />
              <div className={s.time}>
                <span>{clock(time)}</span>
                <span>{clock(selected.audio.duration)}</span>
              </div>
            </div>
            <div
              className={s.transcript}
              role="region"
              aria-label="Transcription de l’échantillon"
            >
              {selected.scenario.turns.map((turn, i) => {
                const segment = selected.audio!.segments[i],
                  current = time >= segment.start && time < segment.end;
                return (
                  <div
                    key={i}
                    className={`${s.turn} ${current ? s.currentTurn : ""}`}
                    aria-current={current ? "true" : undefined}
                  >
                    <strong>
                      {
                        selected.scenario.speakers.find(
                          (speaker) => speaker.id === turn.speakerId,
                        )!.name
                      }
                      <small>{clock(segment.start)}</small>
                    </strong>
                    <p>{turn.text}</p>
                    <TooltipButton
                      tooltip="Écouter cette réplique"
                      aria-label={`Écouter la réplique ${i + 1}`}
                      className={s.mini}
                      onClick={() => void play(selected, segment)}
                    >
                      <Play size={17} />
                    </TooltipButton>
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
      </section>
      {confirmDialog}
    </div>
  );
}
