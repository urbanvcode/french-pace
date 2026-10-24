"use client";
import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import {
  AudioLines,
  FileText,
  ChevronRight,
  ArrowLeft,
  Check,
  History,
  Plus,
  Cloud,
  Cpu,
  Headphones,
  Library,
  Settings2,
  Trash2,
  LoaderCircle,
  RefreshCw,
  Sparkles,
  Wallet,
} from "lucide-react";
import QuotedText from "@/components/ui/QuotedText";
import TooltipButton from "@/components/ui/TooltipButton";
import ElevenVoiceBrowser from "@/components/settings/ElevenVoiceBrowser";
import ElevenVoicePreview from "@/components/settings/ElevenVoicePreview";
import { activityVoiceCast } from "@/lib/activity-voice-cast";
import { useAIProvider } from "@/lib/use-ai-provider";
import type { ElevenLabAccount } from "@/lib/audio-lab-elevenlabs";
import type {
  ActivityAudioChoice,
  ActivityAudioVersion,
} from "@/lib/activity-audio-versions";
import type { ListeningExercise } from "@/lib/schedule/listening-content";
import type { ListeningAudio } from "@/lib/listening-audio";
import s from "./ActivityAudioStudio.module.css";

export default function ActivityAudioStudio({
  attemptId,
  exercise,
  onSelect,
}: {
  attemptId: string;
  exercise: Omit<ListeningExercise, "questions">;
  onSelect: (audio: ListeningAudio | null) => void;
}) {
  const [provider, setProvider] =
      useState<ActivityAudioChoice["provider"]>("elevenlabs"),
    [versions, setVersions] = useState<ActivityAudioVersion[]>([]),
    [selected, setSelected] = useState("");
  const [account, setAccount] = useState<ElevenLabAccount>({
      configured: false,
    }),
    [voices, setVoices] = useState<Record<string, string>>({}),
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
  useEffect(() => {
    const close = (event: PointerEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) {
        setOpen(false);
        setSettingsOpen(false);
        setStudioOpen(false);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        setOpen(false);
        setSettingsOpen(false);
        setStudioOpen(false);
      }
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", escape);
    };
  }, []);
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
    }
  }, [attemptId, choose]);
  useEffect(() => {
    selectedRef.current = "";
    setSelected("");
    setVersions([]);
    setQuote(null);
    setVoices({});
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
  return (
    <div
      ref={panelRef}
      className={s.studio}
      aria-label="Studio audio de l’activité"
    >
      <TooltipButton
        className={s.studioTrigger}
        tooltip="Studio audio"
        aria-label="Studio audio"
        aria-expanded={studioOpen}
        onClick={() => {
          setStudioOpen(!studioOpen);
          setMenuOpen(!quote && !estimating && !error);
          setSettingsOpen(false);
          setOpen(false);
        }}
      >
        {busy ? (
          <LoaderCircle size={20} className={s.spinning} />
        ) : (
          <AudioLines size={20} />
        )}
      </TooltipButton>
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
          className={`${s.settingsPopover} ${s.studioMenu}`}
          popover="manual"
          data-audio-panel
          role="region"
          aria-label="Options du studio audio"
        >
          <strong>Studio audio</strong>
          <button
            type="button"
            className={s.menuAction}
            aria-label="Réglages audio et voix"
            onClick={() => {
              setMenuOpen(false);
              setSettingsOpen(true);
            }}
          >
            <Settings2 size={20} />
            <span>
              Voix et moteur audio
              <small>Attribution automatique et personnalisation</small>
            </span>
          </button>
          <button
            type="button"
            className={s.menuAction}
            aria-label="Enregistrements conservés"
            onClick={() => {
              setMenuOpen(false);
              setOpen(true);
            }}
          >
            <History size={20} />
            <span>
              Enregistrements et préparations
              <small>
                Retrouver les audios et les interprétations préparées
              </small>
            </span>
          </button>
          <button
            type="button"
            className={s.menuAction}
            aria-label="Nouvelle version audio"
            disabled={busy || active || !aiReady}
            onClick={() => {
              setMenuOpen(false);
              void estimate();
            }}
          >
            <Plus size={20} />
            <span>
              Nouvelle version
              <small>Préparer l’interprétation et estimer le coût</small>
            </span>
          </button>
        </div>
      )}
      {studioOpen && settingsOpen && (
        <div
          className={s.settingsPopover}
          popover="manual"
          data-audio-panel
          role="region"
          aria-label="Réglages audio et voix"
        >
          <button
            type="button"
            className={s.menuBack}
            aria-label="Retour au studio audio"
            onClick={() => {
              setSettingsOpen(false);
              setMenuOpen(true);
            }}
          >
            <ArrowLeft size={20} /> Studio audio
          </button>
          <p>
            Les voix françaises sont attribuées automatiquement selon les rôles.
            Vous pouvez les remplacer ici.
          </p>
          <div className={s.providers}>
            {(
              [
                {
                  id: "elevenlabs",
                  name: "ElevenLabs",
                  detail: "Dialogue expressif · crédits",
                  icon: Cloud,
                },
                {
                  id: "local-natural",
                  name: "Local · Naturel",
                  detail: "Expressif réglé · sans crédit API",
                  icon: Cpu,
                },
                {
                  id: "local-design",
                  name: "Local · VoiceDesign",
                  detail: "Identités décrites · sans crédit API",
                  icon: Cpu,
                },
                {
                  id: "standard",
                  name: "Français standard",
                  detail: "Voix Edge · sans crédit ElevenLabs",
                  icon: Headphones,
                },
              ] as const
            ).map((option) => (
              <button
                type="button"
                className={`${s.provider} ${provider === option.id ? s.chosen : ""}`}
                key={option.id}
                aria-pressed={provider === option.id}
                onClick={() => {
                  setProvider(option.id);
                  setQuote(null);
                }}
              >
                <option.icon size={20} />
                <strong>{option.name}</strong>
                <small>{option.detail}</small>
              </button>
            ))}
          </div>
          {provider === "elevenlabs" && (
            <>
              <div className={s.balance}>
                <Wallet size={20} />
                {account.configured ? (
                  <strong>
                    {account.remaining?.toLocaleString("fr-FR")} crédits
                    disponibles
                  </strong>
                ) : (
                  <a href="/settings/audio-lab">
                    Connecter ElevenLabs dans les réglages audio
                  </a>
                )}
                <TooltipButton
                  className={s.icon}
                  tooltip="Actualiser les crédits et les voix"
                  aria-label="Actualiser les crédits"
                  onClick={() => void connection()}
                >
                  <RefreshCw size={20} />
                </TooltipButton>
              </div>
              <div className={s.voices}>
                {exercise.speakers.map((speaker) => {
                  const voice = account.voices?.find(
                    (v) => v.id === voices[speaker.id],
                  );
                  return (
                    <div className={s.voice} key={speaker.id}>
                      <span>
                        <strong>{speaker.name}</strong>
                        <small>
                          {voice?.name || "Choisir une voix française"}
                        </small>
                      </span>
                      <ElevenVoicePreview
                        url={voice?.preview}
                        name={voice?.name || speaker.name}
                      />
                      <TooltipButton
                        className={s.icon}
                        tooltip={`Choisir la voix de ${speaker.name}`}
                        aria-label={`Choisir la voix de ${speaker.name}`}
                        onClick={() => setBrowsing(speaker.id)}
                      >
                        <Library size={20} />
                      </TooltipButton>
                    </div>
                  );
                })}
              </div>
              {browsing && (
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
              )}
            </>
          )}
        </div>
      )}
      {studioOpen &&
        (quote || estimating || error) &&
        !menuOpen &&
        !settingsOpen &&
        !open && (
          <div
            className={`${s.settingsPopover} ${s.preparationPanel}`}
            popover="manual"
            data-audio-panel
            role="region"
            aria-label="Préparation audio"
          >
            <button
              type="button"
              className={s.menuBack}
              aria-label="Retour au studio audio"
              onClick={() => setMenuOpen(true)}
            >
              <ArrowLeft size={20} /> Studio audio
            </button>
            {estimating && (
              <div className={s.waitingPanel} role="status" aria-live="polite">
                <div className={s.waitingArtwork} aria-hidden="true">
                  <div className={s.audioWave}>
                    {Array.from({ length: 9 }, (_, index) => (
                      <i
                        key={index}
                        style={{ "--bar": index } as React.CSSProperties}
                      />
                    ))}
                  </div>
                </div>
                <span className={s.stageLabel}>NOUVELLE ÉCOUTE</span>
                <h4>Préparation de la nouvelle version…</h4>
                <p>
                  {refining
                    ? "Les intentions, les réactions et les pauses prennent forme pour donner vie au dialogue."
                    : "Les voix et les passages sont préparés pour votre nouvelle écoute."}
                </p>
                <ol
                  className={s.preparationSteps}
                  aria-label="Étapes de préparation"
                >
                  <li aria-current="step">
                    <LoaderCircle size={20} className={s.spinning} />
                    <span>
                      {refining
                        ? "Interprétation du dialogue"
                        : "Préparation des voix"}
                      <small>En cours</small>
                    </span>
                  </li>
                  <li>
                    <Wallet size={20} />
                    <span>
                      Estimation du coût<small>À suivre</small>
                    </span>
                  </li>
                </ol>
                <div className={s.waitingNote}>
                  Vous pouvez fermer ce panneau et poursuivre votre activité.
                  Retrouvez la préparation dans le studio audio.
                </div>
              </div>
            )}
            {!estimating && error && (
              <div role="alert">
                <p>{error}</p>
                <button
                  type="button"
                  className={s.menuAction}
                  disabled={busy}
                  onClick={() => void estimate()}
                >
                  <RefreshCw size={20} /> Réessayer la préparation
                </button>
              </div>
            )}
            {!estimating && quote && (
              <>
                <header className={s.readyHeading}>
                  <span className={s.readyIcon}>
                    <AudioLines size={20} />
                  </span>
                  <div>
                    <span className={s.stageLabel}>NOUVELLE ÉCOUTE</span>
                    <h4>Votre version est prête</h4>
                  </div>
                  <span className={s.readyBadge}>
                    <Check size={20} /> Prête
                  </span>
                </header>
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
                      ? "ElevenLabs · facturation au lancement"
                      : `Sans crédit ElevenLabs · ${quote.total} ${quote.total === 1 ? "passage" : "passages"}`}
                  </small>
                </div>
                {quote.provider === "elevenlabs" && (
                  <div className={s.creditBalance}>
                    <Wallet size={20} />
                    <span>Crédits disponibles</span>
                    <strong>
                      {typeof account.remaining === "number"
                        ? account.remaining.toLocaleString("fr-FR")
                        : "…"}
                    </strong>
                    <TooltipButton
                      className={s.balanceRefresh}
                      tooltip="Actualiser les crédits disponibles"
                      aria-label="Actualiser les crédits disponibles"
                      onClick={() => void connection()}
                    >
                      <RefreshCw size={20} />
                    </TooltipButton>
                  </div>
                )}
                <div
                  className={s.castChips}
                  aria-label="Personnages du dialogue"
                >
                  {exercise.speakers.map((speaker) => (
                    <span key={speaker.id}>
                      <span className={s.castDot} />
                      {speaker.name}
                    </span>
                  ))}
                </div>
                <details className={s.directionDetails}>
                  <summary>
                    <span>Interprétation préparée</span>
                    <small>
                      {quote.cues.length}{" "}
                      {quote.cues.length === 1 ? "indication" : "indications"}
                    </small>
                  </summary>
                  <p>
                    Les paroles d’origine sont conservées. Les indications
                    guident les voix et le rythme.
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
                  <TooltipButton
                    className={s.generateButton}
                    tooltip="Générer cette version audio"
                    aria-label="Générer cette version audio"
                    disabled={busy || active}
                    onClick={() => void generate()}
                  >
                    <Sparkles size={20} />
                    <span>Générer l’audio</span>
                  </TooltipButton>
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
          className={`${s.settingsPopover} ${s.versions}`}
          popover="manual"
          data-audio-panel
          role="region"
          aria-label="Versions audio conservées"
        >
          <button
            type="button"
            className={s.menuBack}
            aria-label="Retour au studio audio"
            onClick={() => {
              setOpen(false);
              setMenuOpen(true);
            }}
          >
            <ArrowLeft size={20} /> Studio audio
          </button>
          <strong>Votre bibliothèque audio</strong>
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
                  const label = `${version.provider === "elevenlabs" ? "ElevenLabs" : version.provider === "legacy" ? "Audio existant" : version.provider === "standard" ? "Français standard" : "Local"} · ${section.kind === "audio" ? "audio" : section.kind === "draft" ? "préparation" : "génération"} ${index + 1}`;
                  const date = version.createdAt
                    ? new Date(version.createdAt).toLocaleString("fr-FR", {
                        day: "numeric",
                        month: "short",
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "";
                  return (
                    <div
                      className={`${s.version} ${section.kind === "draft" ? s.draftVersion : ""} ${section.kind === "audio" && selected === version.id ? s.chosen : ""}`}
                      key={version.id}
                    >
                      {section.kind === "audio" ? (
                        <button
                          type="button"
                          className={s.versionChoice}
                          aria-label={`Écouter l’enregistrement ${label}`}
                          aria-pressed={selected === version.id}
                          onClick={() => choose(version)}
                        >
                          <Headphones size={20} />
                          <span>
                            <strong>{label}</strong>
                            <small>
                              {date}
                              {version.chargedCredits !== undefined
                                ? ` · ${version.chargedCredits} crédits facturés`
                                : ""}
                            </small>
                          </span>
                          <span className={s.selectionMark}>
                            {selected === version.id && <Check size={20} />}
                          </span>
                        </button>
                      ) : section.kind === "draft" ? (
                        <div className={s.preparedCard}>
                          <div className={s.preparedHeader}>
                            <span className={s.preparedArtwork}>
                              <FileText size={20} />
                            </span>
                            <div>
                              <strong>Interprétation {index + 1}</strong>
                              <small>
                                {version.provider === "elevenlabs"
                                  ? "ElevenLabs"
                                  : "Voix locales"}{" "}
                                · {date}
                              </small>
                            </div>
                          </div>
                          <div className={s.preparedState}>
                            <span>
                              <Sparkles size={20} />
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
                                  "Sans crédit API"
                                )}
                              </strong>
                            </div>
                            <button
                              type="button"
                              className={s.reviewPrepared}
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
                              <ChevronRight size={20} />
                            </button>
                          </div>
                        </div>
                      ) : (
                        <div className={s.draftContent}>
                          <LoaderCircle
                            size={20}
                            className={
                              version.status === "running"
                                ? s.spinning
                                : undefined
                            }
                          />
                          <div>
                            <strong>{label}</strong>
                            <small>{date}</small>
                            <small>{version.stage}</small>
                          </div>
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
                          <TooltipButton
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
                            <Trash2 size={20} />
                          </TooltipButton>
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
            <p className={s.historyHint}>
              Vos préparations et enregistrements apparaîtront ici.
            </p>
          )}
        </div>
      )}
    </div>
  );
}
