"use client";
import {
  useCallback,
  useMemo,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AlertCircle,
  AudioLines,
  Eye,
  FileText,
  ChevronRight,
  Cloud,
  Headphones,
  Laptop,
  Library,
  Settings2,
  Wallet,
} from "lucide-react";
import QuotedText from "@/components/ui/QuotedText";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { GeneratingState } from "@/components/ui/Progress";
import {
  AddIcon,
  AiIcon,
  BackIcon,
  CorrectIcon,
  DeleteIcon,
  HistoryIcon,
  LaterIcon,
  LoadingIcon,
  RefreshIcon,
} from "@/components/ui/icons";
import ElevenVoiceBrowser from "@/components/settings/ElevenVoiceBrowser";
import ElevenVoicePreview from "@/components/settings/ElevenVoicePreview";
import { activityVoiceCast } from "@/lib/activity-voice-cast";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { ElevenLabAccount } from "@/lib/audio-lab-elevenlabs";
import type {
  ActivityAudioChoice,
  ActivityAudioVersion,
} from "@/lib/activity-audio-versions";
import { activityAudioExercise, type AudioExercise } from "@/lib/activity-audio-exercise";
import type { ListeningAudio } from "@/lib/listening-audio";
import s from "./ActivityAudioStudio.module.css";

const engines = [
  {
    id: "elevenlabs",
    name: "Voix premium",
    detail: "Dialogue expressif · crédits",
    icon: Cloud,
    paid: true,
  },
  {
    id: "local-natural",
    name: "Local · Naturel",
    detail: "Expressif réglé · sans crédit",
    icon: Laptop,
    paid: false,
  },
  {
    id: "local-design",
    name: "Local · Voix décrites",
    detail: "Identités décrites · sans crédit",
    icon: Laptop,
    paid: false,
  },
  {
    id: "standard",
    name: "Français standard",
    detail: "Voix du système · sans crédit",
    icon: Headphones,
    paid: false,
  },
] as const;
const closeDelay = 160;

export default function ActivityAudioStudio({
  attemptId,
  exercise: inputExercise,
  onSelect,
}: {
  attemptId: string;
  exercise: AudioExercise;
  onSelect: (audio: ListeningAudio | null) => void;
}) {
  const exercise = useMemo(() => activityAudioExercise(inputExercise), [inputExercise]);
  const [provider, setProvider] =
      useState<ActivityAudioChoice["provider"]>("elevenlabs"),
    [versions, setVersions] = useState<ActivityAudioVersion[]>([]),
    [selected, setSelected] = useState("");
  const [account, setAccount] = useState<ElevenLabAccount>({
      configured: false,
    }),
    [voices, setVoices] = useState<Record<string, string>>({}),
    inheritedApplied = useRef(false),
    [maxCredits] = useState(20000);
  const [quote, setQuote] = useState<ActivityAudioVersion | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [browsing, setBrowsing] = useState<string | null>(null),
    [open, setOpen] = useState(false);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [studioOpen, setStudioOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(true);
  const { provider: aiProvider, ready: aiReady } = useAIProvider();
  const panelRef = useRef<HTMLDivElement>(null);
  // Panels fade out briefly before they unmount; reopening cancels the exit.
  const [closing, setClosing] = useState(false);
  const closeTimer = useRef<number | undefined>(undefined);
  const dismiss = useRef(() => {});
  dismiss.current = () => {
    if (!studioOpen || closing) return;
    const finish = () => {
      setOpen(false);
      setSettingsOpen(false);
      setStudioOpen(false);
      setClosing(false);
    };
    window.clearTimeout(closeTimer.current);
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches)
      return finish();
    setClosing(true);
    closeTimer.current = window.setTimeout(finish, closeDelay);
  };
  useEffect(() => () => window.clearTimeout(closeTimer.current), []);
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!panelRef.current?.contains(event.target as Node))
        dismiss.current();
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") dismiss.current();
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);
  // The saved versions and the voice account arrive after the first paint. A new version asks for
  // voices and its quote is dropped when they change, so it waits until both have answered.
  const [loaded, setLoaded] = useState({ versions: false, connection: false });
  const ready = loaded.versions && loaded.connection;
  const [refining, setRefining] = useState(false);
  const [estimating, setEstimating] = useState(false);
  useLayoutEffect(() => {
    const panels =
      panelRef.current?.querySelectorAll<HTMLElement>("[data-audio-panel]");
    const position = () => {
      const anchor = panelRef.current?.getBoundingClientRect();
      if (!anchor) return;
      panels?.forEach((panel) => {
        if (!panel.matches(":popover-open")) panel.showPopover();
        const width = panel.getBoundingClientRect().width;
        panel.style.left = `${Math.max(12, Math.min(anchor.right - width, window.innerWidth - width - 12))}px`;
        panel.style.top = `${Math.max(12, Math.min(anchor.bottom + 8, window.innerHeight - panel.getBoundingClientRect().height - 12))}px`;
      });
    };
    position();
    const resize = new ResizeObserver(position);
    panels?.forEach((panel) => resize.observe(panel));
    window.addEventListener("resize", position);
    window.addEventListener("scroll", position, true);
    return () => {
      resize.disconnect();
      window.removeEventListener("resize", position);
      window.removeEventListener("scroll", position, true);
    };
  }, [
    settingsOpen,
    open,
    quote,
    versions,
    error,
    studioOpen,
    menuOpen,
    estimating,
  ]);

  const selectedRef = useRef(""),
    requestRevision = useRef(0);
  const creditedVersions = useRef(new Set<string>());
  useEffect(() => {
    const fresh = versions.filter(
      (v) =>
        v.provider === "elevenlabs" &&
        v.status === "ready" &&
        !creditedVersions.current.has(v.id),
    );
    if (fresh.length) {
      fresh.forEach((v) => creditedVersions.current.add(v.id));
      void connection();
    }
  }, [versions]);
  const active = versions.some(
    (version) => version.status === "queued" || version.status === "running",
  );
  const choose = useCallback(
    (version: ActivityAudioVersion) => {
      if (!version.audio) return;
      selectedRef.current = version.id;
      setSelected(version.id);
      onSelect(version.audio);
      try {
        localStorage.setItem(
          `frenchprep:audio-version:${attemptId}`,
          version.id,
        );
      } catch {}
    },
    [attemptId, onSelect],
  );
  const refresh = useCallback(async () => {
    try {
      const response = await fetch(
        `/api/scheduled-activities/audio/versions?attemptId=${encodeURIComponent(attemptId)}`,
        { cache: "no-store" },
      );
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setVersions(data.versions);
      // A character returning from an earlier version keeps their voice.
      const inherited: Record<string, string> = data.inherited || {};
      if (Object.keys(inherited).length && !inheritedApplied.current) {
        inheritedApplied.current = true;
        setVoices((current) => ({ ...current, ...inherited }));
      }
      const current = data.versions.find(
        (version: ActivityAudioVersion) => version.id === selectedRef.current,
      );
      if (current?.status === "ready" && current.audio) choose(current);
      else if (!selectedRef.current) {
        let saved = "";
        try {
          saved =
            localStorage.getItem(`frenchprep:audio-version:${attemptId}`) || "";
        } catch {}
        const ready =
          data.versions.find(
            (v: ActivityAudioVersion) => v.id === saved && v.status === "ready",
          ) ||
          data.versions.find((v: ActivityAudioVersion) => v.status === "ready");
        if (ready) choose(ready);
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Chargement impossible.",
      );
    } finally {
      setLoaded((state) =>
        state.versions ? state : { ...state, versions: true },
      );
    }
  }, [attemptId, choose]);
  useEffect(() => {
    selectedRef.current = "";
    setSelected("");
    setVersions([]);
    setQuote(null);
    setVoices({});
    inheritedApplied.current = false;
    setLoaded((state) => ({ ...state, versions: false }));
    onSelect(null);
    void refresh();
  }, [attemptId, onSelect, refresh]);
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => void refresh(), 1500);
    return () => clearInterval(timer);
  }, [active, refresh]);
  async function connection() {
    try {
      const response = await fetch("/api/audio-lab/elevenlabs", {
        cache: "no-store",
      });
      const data = await response.json();
      if (!response.ok) throw new Error(data.error);
      setAccount(data);
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Connexion indisponible.",
      );
    } finally {
      setLoaded((state) =>
        state.connection ? state : { ...state, connection: true },
      );
    }
  }
  useEffect(() => {
    void connection();
  }, []);
  useEffect(
    () =>
      setVoices((current) => {
        const next = activityVoiceCast(
          exercise.speakers,
          account.voices || [],
          current,
          exercise.dialoguePlan?.speakerGoals,
          attemptId,
        );
        return JSON.stringify(current) === JSON.stringify(next)
          ? current
          : next;
      }),
    [account, exercise.speakers, exercise.dialoguePlan, attemptId],
  );

  useEffect(() => {
    requestRevision.current++;
  }, [provider, voices, maxCredits, exercise, aiProvider]);
  async function command(body: unknown) {
    const response = await fetch("/api/scheduled-activities/audio/versions", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });
    const data = await response.json();
    if (!response.ok) throw new Error(data.error);
    return data;
  }
  async function estimate() {
    if (!ready) return;
    const revision = ++requestRevision.current;
    setBusy(true);
    setError("");
    setQuote(null);
    setRefining(provider === "elevenlabs");
    setEstimating(true);
    setMenuOpen(false);
    setSettingsOpen(false);
    setOpen(false);
    try {
      const data = await command({
        action: "quote",
        attemptId,
        choice: {
          provider,
          voices: provider === "elevenlabs" ? voices : {},
          maxCredits,
        },
        aiProvider,
      });
      if (revision === requestRevision.current) {
        setQuote(data.version);
        setVersions((current) => [
          data.version,
          ...current.filter((version) => version.id !== data.version.id),
        ]);
        if (typeof data.remaining === "number")
          setAccount((current) => ({ ...current, remaining: data.remaining }));
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Estimation impossible.",
      );
    } finally {
      setBusy(false);
      setRefining(false);
      setEstimating(false);
    }
  }
  async function generate() {
    if (!quote) return;
    setBusy(true);
    setError("");
    try {
      const data = await command({
        action: "generate",
        attemptId,
        id: quote.id,
      });
      selectedRef.current = data.version.id;
      setSelected(data.version.id);
      setQuote(null);
      setOpen(true);
      setMenuOpen(false);
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Génération interrompue.",
      );
    } finally {
      setBusy(false);
    }
  }
  async function removeVersion(version: ActivityAudioVersion) {
    setBusy(true);
    setError("");
    try {
      await command({ action: "delete", attemptId, id: version.id });
      if (quote?.id === version.id) setQuote(null);
      if (selectedRef.current === version.id) {
        selectedRef.current = "";
        setSelected("");
        onSelect(null);
        localStorage.removeItem(`frenchprep:audio-version:${attemptId}`);
      }
      await refresh();
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Suppression impossible.",
      );
    } finally {
      setBusy(false);
    }
  }
  const engine = engines.find((option) => option.id === provider)!;
  // Panels are the shared frost material; they rise in and fall out with the shared motion.
  const panelClass = (...extra: string[]) =>
    [s.panel, ...extra, "material-frost", closing ? "motion-exit" : "motion-enter"].join(" ");
  const progressing = versions.find(
    (version) => version.status === "running" || version.status === "queued",
  );
  const readyCount = versions.filter(
    (version) => version.status === "ready" && version.audio,
  ).length;
  const percent = (version: ActivityAudioVersion) =>
    version.total > 0
      ? Math.round((Math.min(version.completed, version.total) / version.total) * 100)
      : 0;
  const panelHead = (title: string, back: () => void, meta?: string) => (
    <header className={s.panelHead}>
      <ControlButton
        variant="icon"
        tooltip="Retour au studio audio"
        className={s.back}
        onClick={back}
      >
        <BackIcon size={16} />
      </ControlButton>
      <strong>{title}</strong>
      {meta && <small>{meta}</small>}
    </header>
  );
  return (
    <div
      ref={panelRef}
      className={s.studio}
      data-closing={closing || undefined}
      aria-label="Studio audio de l’activité"
    >
      <ControlButton
        variant="icon"
        className={s.trigger}
        tooltip="Studio audio"
        aria-label="Studio audio"
        aria-expanded={studioOpen}
        data-active={active || undefined}
        onClick={() => {
          if (studioOpen && !closing) return dismiss.current();
          window.clearTimeout(closeTimer.current);
          setClosing(false);
          setStudioOpen(true);
          setMenuOpen(!quote && !estimating && !error);
          setSettingsOpen(false);
          setOpen(false);
        }}
      >
        {busy ? (
          <LoadingIcon size={16} className="motion-turn" />
        ) : (
          <AudioLines size={16} />
        )}
        {active && (
          <span className={`${s.triggerDot} motion-breathe`} aria-hidden="true" />
        )}
      </ControlButton>
      <span className={s.summary} role="status">
        {refining
          ? "Préparation de l’interprétation…"
          : active
            ? "Génération en cours…"
            : versions.some((v) => v.status === "ready")
              ? "Audio prêt"
              : "Préparer une version audio"}
      </span>
      {studioOpen && menuOpen && (
        <div
          className={panelClass(s.studioMenu)}
          popover="manual"
          data-audio-panel
          role="region"
          aria-label="Options du studio audio"
        >
          <header className={s.menuHead}>
            <span className={s.menuGlyph}>
              <AudioLines size={18} />
            </span>
            <div>
              <strong>Studio audio</strong>
              <small>
                La voix de l’application reste gratuite. Rien n’est généré
                sans votre accord.
              </small>
            </div>
          </header>
          {progressing && (
            <div className={s.liveProgress} aria-hidden="true">
              <span>
                <LoadingIcon size={14} className="motion-turn" />
                {progressing.status === "queued"
                  ? "Génération en attente"
                  : "Génération en cours"}
                <b>
                  {progressing.completed > 0 ? `${percent(progressing)} %` : ""}
                </b>
              </span>
              <i
                className={s.track}
                data-indeterminate={!progressing.completed || undefined}
              >
                <i style={{ width: `${percent(progressing)}%` }} />
              </i>
            </div>
          )}
          <div className={s.menuList}>
            <SurfaceButton
              className={s.menuAction}
              aria-label="Réglages audio et voix"
              onClick={() => {
                setMenuOpen(false);
                setSettingsOpen(true);
              }}
            >
              <span className={s.menuIcon}>
                <Settings2 size={17} />
              </span>
              <span className={s.menuText}>
                Voix et audio
                <small>
                  {engine.name} · {engine.paid ? "crédits" : "gratuit"}
                </small>
              </span>
              <ChevronRight size={16} className={s.chevron} />
            </SurfaceButton>
            <SurfaceButton
              className={s.menuAction}
              aria-label="Enregistrements conservés"
              onClick={() => {
                setMenuOpen(false);
                setOpen(true);
              }}
            >
              <span className={s.menuIcon}>
                <HistoryIcon size={17} />
              </span>
              <span className={s.menuText}>
                Enregistrements et préparations
                <small>
                  {versions.length
                    ? `${readyCount} ${readyCount === 1 ? "audio prêt" : "audios prêts"} · ${versions.length - readyCount} autre${versions.length - readyCount === 1 ? "" : "s"}`
                    : "Aucun enregistrement pour l’instant"}
                </small>
              </span>
              {versions.length > 0 && (
                <span className={s.count}>{versions.length}</span>
              )}
              <ChevronRight size={16} className={s.chevron} />
            </SurfaceButton>
            <SurfaceButton
              className={`${s.menuAction} ${s.menuPrimary}`}
              aria-label="Nouvelle version audio"
              disabled={busy || active || !aiReady || !ready}
              onClick={() => {
                setMenuOpen(false);
                void estimate();
              }}
            >
              <span className={s.menuIcon}>
                <AddIcon size={17} />
              </span>
              <span className={s.menuText}>
                Nouvelle version
                <small>
                  Préparer l’interprétation, puis voir le coût avant de
                  générer
                </small>
              </span>
              <ChevronRight size={16} className={s.chevron} />
            </SurfaceButton>
          </div>
        </div>
      )}
      {studioOpen && settingsOpen && (
        <div
          className={panelClass(s.settingsPanel)}
          popover="manual"
          data-audio-panel
          role="region"
          aria-label="Réglages audio et voix"
        >
          {panelHead("Voix et audio", () => {
            setSettingsOpen(false);
            setMenuOpen(true);
          })}
          <p className={s.lead}>
            Les voix françaises sont attribuées automatiquement selon les rôles.
            Vous pouvez les remplacer ici.
          </p>
          <h4 className={s.sectionLabel}>Moteur</h4>
          <div className={s.engines} role="group" aria-label="Moteur audio">
            {engines.map((option) => (
              <SurfaceButton
                className={s.engine}
                key={option.id}
                aria-pressed={provider === option.id}
                onClick={() => {
                  setProvider(option.id);
                  setQuote(null);
                }}
              >
                <span className={s.engineTop}>
                  <span className={s.engineIcon}>
                    <option.icon size={16} />
                  </span>
                  <span
                    className={s.costTag}
                    data-paid={option.paid || undefined}
                  >
                    {option.paid ? "Crédits" : "Gratuit"}
                  </span>
                </span>
                <strong>{option.name}</strong>
                <small>{option.detail}</small>
                <span className={s.engineCheck} aria-hidden="true">
                  <CorrectIcon size={12} />
                </span>
              </SurfaceButton>
            ))}
          </div>
          {provider === "elevenlabs" ? (
            <>
              <h4 className={s.sectionLabel}>Compte de voix premium</h4>
              <div className={s.balance}>
                <span className={s.balanceIcon}>
                  <Wallet size={16} />
                </span>
                {account.configured ? (
                  <span className={s.balanceText}>
                    <strong>
                      {account.remaining?.toLocaleString("fr-FR")} crédits
                      disponibles
                    </strong>
                    <small>Débités seulement après votre confirmation</small>
                  </span>
                ) : (
                  <span className={s.balanceText}>
                    <a href="/settings/audio-lab">
                      Connecter la voix premium dans les réglages audio
                    </a>
                    <small>Les autres voix restent disponibles</small>
                  </span>
                )}
                <ControlButton
                  variant="icon"
                  className={s.inlineIcon}
                  tooltip="Actualiser les crédits et les voix"
                  aria-label="Actualiser les crédits"
                  onClick={() => void connection()}
                >
                  <RefreshIcon size={15} />
                </ControlButton>
              </div>
              <h4 className={s.sectionLabel}>Voix des personnages</h4>
              <div className={s.voices}>
                {exercise.speakers.map((speaker) => {
                  const voice = account.voices?.find(
                    (v) => v.id === voices[speaker.id],
                  );
                  return (
                    <div className={s.voice} key={speaker.id}>
                      <span className={s.avatar} aria-hidden="true">
                        {speaker.name.slice(0, 1)}
                      </span>
                      <span className={s.voiceText}>
                        <strong>{speaker.name}</strong>
                        <small>
                          {voice?.name || "Choisir une voix française"}
                        </small>
                      </span>
                      <ControlGroup className={s.voiceTools} aria-label={`Voix de ${speaker.name}`}>
                        <ElevenVoicePreview
                          url={voice?.preview}
                          name={voice?.name || speaker.name}
                        />
                        <ControlButton
                          variant="icon"
                          className={s.inlineButton}
                          tooltip={`Choisir la voix de ${speaker.name}`}
                          aria-label={`Choisir la voix de ${speaker.name}`}
                          onClick={() => setBrowsing(speaker.id)}
                        >
                          <Library size={15} />
                        </ControlButton>
                      </ControlGroup>
                    </div>
                  );
                })}
              </div>
              {browsing && (
                <div className={s.browser}>
                  <ElevenVoiceBrowser
                    gender={
                      exercise.speakers.find((s) => s.id === browsing)!.gender
                    }
                    onClose={() => setBrowsing(null)}
                    onChoose={(voice) => {
                      setQuote(null);
                      setAccount((current) => ({
                        ...current,
                        voices: [
                          ...(current.voices || []).filter(
                            (v) => v.id !== voice.id,
                          ),
                          voice,
                        ],
                      }));
                      setVoices((current) => ({
                        ...current,
                        [browsing]: voice.id,
                      }));
                    }}
                  />
                </div>
              )}
            </>
          ) : (
            <p className={s.freeNote}>
              <CorrectIcon size={14} /> Cette voix ne consomme aucun crédit
              premium. Les voix sont choisies automatiquement.
            </p>
          )}
        </div>
      )}
      {studioOpen &&
        (quote || estimating || error) &&
        !menuOpen &&
        !settingsOpen &&
        !open && (
          <div
            className={panelClass(s.preparationPanel)}
            popover="manual"
            data-audio-panel
            role="region"
            aria-label="Préparation audio"
          >
            {panelHead("Nouvelle version", () => setMenuOpen(true))}
            {estimating && (
              <div className={s.waitingPanel}>
                <span className={s.stageLabel}>NOUVELLE ÉCOUTE</span>
                <GeneratingState
                  title="Préparation de la nouvelle version…"
                  note={
                    refining
                      ? "Voice Director lit le dialogue et prépare les intentions, les réactions et les pauses."
                      : "Les voix et les passages sont préparés pour votre nouvelle écoute."
                  }
                  current={0}
                  steps={[
                    {
                      id: "direction",
                      label: refining
                        ? "Interprétation du dialogue"
                        : "Préparation des voix",
                    },
                    { id: "cost", label: "Estimation du coût" },
                    { id: "audio", label: "Génération de l’audio" },
                  ]}
                />
                <div className={s.waitingNote}>
                  Vous pouvez fermer ce panneau et poursuivre votre activité.
                  Retrouvez la préparation dans le studio audio.
                </div>
              </div>
            )}
            {!estimating && error && (
              <div className={s.errorPanel} role="alert">
                <span className={s.errorIcon}>
                  <AlertCircle size={18} />
                </span>
                <p>{error}</p>
                <ControlButton
                  variant="secondary"
                  disabled={busy || !ready}
                  onClick={() => void estimate()}
                >
                  <RefreshIcon size={14} /> Réessayer la préparation
                </ControlButton>
              </div>
            )}
            {!estimating && quote && (
              <>
                <header className={s.readyHeading}>
                  <span className={s.readyIcon}>
                    <AudioLines size={18} />
                  </span>
                  <div>
                    <span className={s.stageLabel}>NOUVELLE ÉCOUTE</span>
                    <h4>Votre version est prête</h4>
                  </div>
                  <span className={s.readyBadge}>
                    <CorrectIcon size={12} /> Prête
                  </span>
                </header>
                <ol className={s.flow} aria-label="Étapes de la version">
                  <li data-done="true">
                    <CorrectIcon size={11} /> Interprétation
                  </li>
                  <li data-done="true">
                    <CorrectIcon size={11} /> Coût
                  </li>
                  <li aria-current="step">
                    <span>3</span> Audio
                  </li>
                </ol>
                <div className={s.costCard}>
                  <span className={s.costLabel}>
                    {quote.provider === "elevenlabs"
                      ? "Coût estimé de cette version"
                      : "Génération locale"}
                  </span>
                  <div className={s.costAmount}>
                    {quote.provider === "elevenlabs" ? (
                      <>
                        <strong>
                          {quote.estimatedCredits.toLocaleString("fr-FR")}
                        </strong>
                        <span>crédits</span>
                      </>
                    ) : (
                      <strong>Sans crédits</strong>
                    )}
                  </div>
                  <small>
                    {quote.provider === "elevenlabs"
                      ? `Voix premium · ${inputExercise.format === "speaking" ? "conversation et choix d’« Apprendre » · " : ""}facturation au lancement`
                      : `Sans crédit premium · ${quote.total} ${quote.total === 1 ? "passage" : "passages"}${inputExercise.format === "speaking" ? ", choix d’« Apprendre » inclus" : ""}`}
                  </small>
                  {quote.provider === "elevenlabs" && (
                    <div className={s.creditBalance}>
                      <Wallet size={14} />
                      <span>Crédits disponibles</span>
                      <strong>
                        {typeof account.remaining === "number"
                          ? account.remaining.toLocaleString("fr-FR")
                          : "…"}
                      </strong>
                      <ControlButton
                        variant="icon"
                        className={s.inlineButton}
                        tooltip="Actualiser les crédits disponibles"
                        aria-label="Actualiser les crédits disponibles"
                        onClick={() => void connection()}
                      >
                        <RefreshIcon size={13} />
                      </ControlButton>
                    </div>
                  )}
                  {quote.provider === "elevenlabs" &&
                    typeof account.remaining === "number" && (
                      <div
                        className={s.afterBalance}
                        data-short={
                          account.remaining < quote.estimatedCredits ||
                          undefined
                        }
                      >
                        {account.remaining < quote.estimatedCredits
                          ? "Solde insuffisant pour cette estimation"
                          : `Solde estimé après génération : ≈ ${(account.remaining - quote.estimatedCredits).toLocaleString("fr-FR")}`}
                      </div>
                    )}
                </div>
                <div
                  className={s.castChips}
                  aria-label="Personnages du dialogue"
                >
                  {exercise.speakers.map((speaker) => (
                    <span key={speaker.id}>
                      <span className={s.castDot}>
                        {speaker.name.slice(0, 1)}
                      </span>
                      {speaker.name}
                      {quote.voiceNames?.[speaker.id] && (
                        <small>{quote.voiceNames[speaker.id]}</small>
                      )}
                    </span>
                  ))}
                </div>
                <details className={s.directionDetails}>
                  <summary>
                    <AiIcon size={14} className={s.directorIcon} />
                    <span>Interprétation préparée</span>
                    <small>
                      {quote.cues.length}{" "}
                      {quote.cues.length === 1 ? "indication" : "indications"}
                    </small>
                    <ChevronRight size={14} className={s.summaryChevron} />
                  </summary>
                  <p>
                    Voice Director a lu le dialogue et ajouté des indications de
                    jeu : émotion, rythme et pauses. Les paroles d’origine sont
                    conservées.
                  </p>
                  {quote.cues.length ? (
                    <ul className={s.directionList}>
                      {quote.cues.map((cue, index) => (
                        <li key={`${cue.turn}-${index}`}>
                          <div className={s.directionHeading}>
                            <strong>
                              {exercise.speakers.find(
                                (speaker) =>
                                  speaker.id ===
                                  exercise.turns[cue.turn]?.speakerId,
                              )?.name || `Réplique ${cue.turn + 1}`}
                            </strong>
                            <span>{cue.tag}</span>
                          </div>
                          {cue.before && (
                            <p className={s.directionExcerpt}>
                              <QuotedText text={cue.before} />
                            </p>
                          )}
                          <p className={s.directionReason}>{cue.reason}</p>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p>
                      Une interprétation naturelle, sans indication
                      supplémentaire.
                    </p>
                  )}
                </details>
                <footer className={s.generationFooter}>
                  <div className={s.confirmRow}>
                    <ControlButton
                      variant="secondary"
                      aria-label="Garder la préparation pour plus tard"
                      icon={<LaterIcon size={15} />}
                      onClick={() => {
                        setQuote(null);
                        setMenuOpen(true);
                      }}
                    >
                      Plus tard
                    </ControlButton>
                    <ControlButton
                      variant="primary"
                      className={s.generateButton}
                      tooltip="Générer cette version audio"
                      aria-label="Générer cette version audio"
                      disabled={busy || active}
                      onClick={() => void generate()}
                    >
                      <AiIcon size={15} />
                      <span>Générer l’audio</span>
                    </ControlButton>
                  </div>
                  <small>
                    {quote.provider === "elevenlabs"
                      ? "Les crédits sont utilisés uniquement après ce clic. Le coût final dépend du fournisseur."
                      : "Votre nouvelle version sera ajoutée aux enregistrements."}
                  </small>
                </footer>
              </>
            )}
          </div>
        )}
      {studioOpen && open && (
        <div
          className={panelClass(s.versions)}
          popover="manual"
          data-audio-panel
          role="region"
          aria-label="Versions audio conservées"
        >
          {panelHead(
            "Enregistrements",
            () => {
              setOpen(false);
              setMenuOpen(true);
            },
            versions.length ? `${versions.length}` : undefined,
          )}
          {[
            {
              title: "Audios prêts à écouter",
              kind: "audio",
              items: versions.filter((v) => v.status === "ready" && v.audio),
            },
            {
              title: "Interprétations sans audio",
              kind: "draft",
              items: versions.filter((v) => v.status === "quoted"),
            },
            {
              title: "En cours ou interrompues",
              kind: "pending",
              items: versions.filter(
                (v) =>
                  v.status !== "quoted" && !(v.status === "ready" && v.audio),
              ),
            },
          ]
            .filter((section) => section.items.length > 0)
            .map((section) => (
              <section
                className={s.historySection}
                key={section.kind}
                aria-label={section.title}
              >
                <h4>
                  {section.kind === "draft"
                    ? "Interprétations préparées"
                    : section.title}
                  <span>{section.items.length}</span>
                </h4>
                {section.kind === "draft" && (
                  <p className={s.historyHint}>
                    Votre mise en scène est prête. Retrouvez le plan et lancez
                    l’enregistrement quand vous le souhaitez.
                  </p>
                )}
                {section.items.map((version, index) => {
                  const label = `${version.provider === "elevenlabs" ? "Voix premium" : version.provider === "legacy" ? "Audio existant" : version.provider === "standard" ? "Français standard" : "Local"} · ${section.kind === "audio" ? "audio" : section.kind === "draft" ? "préparation" : "génération"} ${index + 1}`;
                  const date = version.createdAt
                    ? new Date(version.createdAt).toLocaleString("fr-FR", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "";
                  const status =
                    version.status === "running"
                      ? "En cours"
                      : version.status === "queued"
                        ? "En attente"
                        : version.status === "failed"
                          ? "Interrompue"
                          : "Sans audio";
                  return (
                    <div
                      className={`${s.version} ${section.kind === "draft" ? s.draftVersion : ""}`}
                      data-selected={
                        (section.kind === "audio" && selected === version.id) ||
                        undefined
                      }
                      key={version.id}
                    >
                      {section.kind === "audio" ? (
                        <SurfaceButton
                          className={s.versionChoice}
                          aria-label={`Écouter l’enregistrement ${label}`}
                          aria-pressed={selected === version.id}
                          onClick={() => choose(version)}
                        >
                          <span className={s.versionIcon}>
                            <Headphones size={15} />
                          </span>
                          <span className={s.versionText}>
                            <strong>{label}</strong>
                            <small>
                              {date}
                              {version.chargedCredits !== undefined
                                ? ` · ${version.chargedCredits} crédits facturés`
                                : ""}
                            </small>
                          </span>
                          <span className={s.selectionMark}>
                            {selected === version.id ? (
                              <>
                                <CorrectIcon size={12} /> En écoute
                              </>
                            ) : (
                              "Écouter"
                            )}
                          </span>
                        </SurfaceButton>
                      ) : section.kind === "draft" ? (
                        <div className={s.preparedCard}>
                          <div className={s.preparedHeader}>
                            <span className={s.versionIcon}>
                              <FileText size={15} />
                            </span>
                            <div>
                              <strong>Interprétation {index + 1}</strong>
                              <small>
                                {version.provider === "elevenlabs"
                                  ? "Voix premium"
                                  : "Voix locales"}{" "}
                                · {date}
                              </small>
                            </div>
                          </div>
                          <div className={s.preparedState}>
                            <span>
                              <AiIcon size={13} />
                              Prête à générer
                            </span>
                            <small>Audio non généré</small>
                          </div>
                          <div className={s.preparedBottom}>
                            <div className={s.preparedEstimate}>
                              <small>Coût estimé</small>
                              <strong>
                                {version.provider === "elevenlabs" ? (
                                  <>
                                    ≈{" "}
                                    {version.estimatedCredits.toLocaleString(
                                      "fr-FR",
                                    )}{" "}
                                    <span>crédits</span>
                                  </>
                                ) : (
                                  "Sans crédit"
                                )}
                              </strong>
                            </div>
                            <ControlButton
                              variant="secondary"
                              className={s.reviewPrepared}
                              icon={<Eye size={14} />}
                              aria-label={`Examiner la préparation ${label}`}
                              onClick={() => {
                                setQuote(version);
                                setMenuOpen(false);
                                setOpen(false);
                                setSettingsOpen(false);
                                setError("");
                              }}
                            >
                              Examiner
                            </ControlButton>
                          </div>
                        </div>
                      ) : (
                        <div className={s.draftContent}>
                          <span className={s.versionIcon}>
                            {version.status === "failed" ? (
                              <AlertCircle size={15} />
                            ) : (
                              <LoadingIcon
                                size={15}
                                className={
                                  version.status === "running"
                                    ? "motion-turn"
                                    : undefined
                                }
                              />
                            )}
                          </span>
                          <div>
                            <strong>{label}</strong>
                            <small>{date}</small>
                            <small>{version.stage}</small>
                          </div>
                          <span
                            className={s.statusPill}
                            data-status={version.status}
                          >
                            {status}
                            {version.status === "running" &&
                              version.completed > 0 &&
                              ` · ${percent(version)} %`}
                          </span>
                        </div>
                      )}
                      {version.status === "running" && (
                        <progress
                          value={
                            version.completed > 0
                              ? version.completed
                              : undefined
                          }
                          max={Math.max(1, version.total)}
                          aria-label={
                            version.completed > 0
                              ? `${version.completed} blocs audio préparés sur ${version.total}`
                              : "Préparation du dialogue en cours"
                          }
                        />
                      )}
                      {version.id !== "legacy" &&
                        !["running", "queued"].includes(version.status) && (
                          <ControlButton
                            variant="icon"
                            className={s.deleteVersion}
                            tooltip={
                              section.kind === "draft"
                                ? "Supprimer cette préparation"
                                : "Supprimer cet enregistrement"
                            }
                            aria-label={
                              section.kind === "draft"
                                ? "Supprimer cette préparation"
                                : "Supprimer cet enregistrement"
                            }
                            disabled={busy}
                            onClick={() => void removeVersion(version)}
                          >
                            <DeleteIcon size={15} />
                          </ControlButton>
                        )}
                      {version.error && (
                        <p className={s.error}>{version.error}</p>
                      )}
                    </div>
                  );
                })}
              </section>
            ))}
          {versions.length === 0 && (
            <div className={s.empty}>
              <span className={s.versionIcon}>
                <HistoryIcon size={15} />
              </span>
              <p className={s.historyHint}>
                Vos préparations et enregistrements apparaîtront ici.
              </p>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
