"use client";


import VisualSelect from "@/components/ui/VisualSelect";
import {
  AudioLines,
  ChevronDown,
  Cpu,
  Mic2,
  Settings2,
  Volume2,
  X,
} from "lucide-react";
import Link from "next/link";
import { createPortal } from "react-dom";
import { useEffect, useRef, useState } from "react";
import {
  AVAILABLE_ASR_MODELS,
  AVAILABLE_VOICES,
  DEFAULT_ASR_SETTINGS,
  DEFAULT_AUDIO_SETTINGS,
  SPEED_OPTIONS,
  buildAudioUrl,
  getAsrSettings,
  getAudioSettings,
  saveAsrSettings,
  saveAudioSettings,
  stopFrenchAudio,
  subscribeAsrSettings,
  subscribeAudioSettings,
} from "@/lib/audioSettings";
import SpeechHardwareStatus from "./SpeechHardwareStatus";

interface PopoverPosition {
  left: number;
  top: number;
}

export default function SpeakingAudioMenu({
  iconOnly = false,
}: {
  iconOnly?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [audio, setAudio] = useState(DEFAULT_AUDIO_SETTINGS);
  const [asr, setAsr] = useState(DEFAULT_ASR_SETTINGS);
  const [popoverPosition, setPopoverPosition] =
    useState<PopoverPosition | null>(null);
  const [tooltipPosition, setTooltipPosition] =
    useState<PopoverPosition | null>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);

  const showTooltip = () => {
    const rect = triggerRef.current?.getBoundingClientRect();
    if (!rect) return;
    const tooltipWidth = 120;
    setTooltipPosition({
      left: Math.max(
        8,
        Math.min(
          rect.left + rect.width / 2 - tooltipWidth / 2,
          window.innerWidth - tooltipWidth - 8,
        ),
      ),
      top: rect.top > 46 ? rect.top - 38 : rect.bottom + 8,
    });
  };

  useEffect(() => {
    setAudio(getAudioSettings());
    setAsr(getAsrSettings());
    const offAudio = subscribeAudioSettings(setAudio);
    const offAsr = subscribeAsrSettings(setAsr);
    return () => {
      offAudio();
      offAsr();
    };
  }, []);

  const getPopoverPosition = () => {
    const trigger = triggerRef.current;
    if (!trigger || typeof window === "undefined") return null;

    const rect = trigger.getBoundingClientRect();
    const width = Math.min(520, window.innerWidth - 24);
    const left = Math.max(
      12,
      Math.min(rect.right - width, window.innerWidth - width - 12),
    );
    const preferredTop = rect.bottom + 8;
    const availableHeight = Math.min(620, window.innerHeight * 0.72);
    const top = Math.min(
      preferredTop,
      Math.max(12, window.innerHeight - availableHeight - 12),
    );
    return { left, top };
  };

  useEffect(() => {
    if (!open) return;
    const reposition = () => {
      const next = getPopoverPosition();
      if (next) setPopoverPosition(next);
    };
    window.addEventListener("resize", reposition);
    window.addEventListener("scroll", reposition, true);
    return () => {
      window.removeEventListener("resize", reposition);
      window.removeEventListener("scroll", reposition, true);
    };
  }, [open]);

  const voice = AVAILABLE_VOICES.find((item) => item.id === audio.voice);
  const model = AVAILABLE_ASR_MODELS.find((item) => item.id === asr.model);

  const selectVoice = (voiceId: string) => {
    const selected = AVAILABLE_VOICES.find((item) => item.id === voiceId);
    if (!selected) return;
    stopFrenchAudio();
    const updated = saveAudioSettings({
      engine: selected.engine,
      voice: selected.id,
    });
    setAudio(updated);
    void fetch(
      buildAudioUrl("Bonjour, prêt pour notre conversation.", updated),
    ).catch(() => {});
  };

  const togglePopover = () => {
    if (open) {
      setOpen(false);
      return;
    }
    const position = getPopoverPosition();
    if (position) setPopoverPosition(position);
    setOpen(true);
  };

  return (
    <div className="speaking-audio-menu">
      <button
        ref={triggerRef}
        className={`${iconOnly ? "button small ghost" : "speaking-audio-trigger"}${open && iconOnly ? " active" : ""}`}
        style={
          iconOnly
            ? {
                padding: "0.3rem 0.55rem",
                height: 30,
                minWidth: 30,
                display: "inline-flex",
                alignItems: "center",
                justifyContent: "center",
                color: "var(--text-muted, #64748b)",
              }
            : undefined
        }
        type="button"
        aria-label="Audio et voix"
        aria-expanded={open}
        onMouseEnter={showTooltip}
        onMouseLeave={() => setTooltipPosition(null)}
        onFocus={showTooltip}
        onBlur={() => setTooltipPosition(null)}
        onClick={togglePopover}
      >
        <Settings2 size={15} />
        {!iconOnly && (
          <>
            <span>
              <b>Audio et voix</b>
              <small>
                {voice?.name || "Voix"} · {model?.name || "Transcription"}
              </small>
            </span>
            <ChevronDown size={14} />
          </>
        )}
      </button>
      {open && popoverPosition && typeof document !== "undefined"
        ? createPortal(
            <div
              className="speaking-audio-popover"
              role="dialog"
              aria-label="Audio et reconnaissance vocale"
              style={{
                position: "fixed",
                top: popoverPosition.top,
                left: popoverPosition.left,
                zIndex: 1000,
                maxHeight: `calc(100vh - ${popoverPosition.top}px - 12px)`,
                overflowY: "auto",
              }}
            >
              <header>
                <div>
                  <small>OPTIONS ORALES</small>
                  <h3>Audio et reconnaissance vocale</h3>
                  <p>
                    Ces choix s’appliquent à Conversation, Épreuves et
                    Prononciation.
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Fermer"
                  onClick={() => setOpen(false)}
                >
                  <X size={16} />
                </button>
              </header>
              <section>
                <label>
                  <span>
                    <Volume2 size={15} />
                    <span>
                      <b>Voix du partenaire</b>
                      <small>
                        Le nouveau choix est appliqué immédiatement et préparé
                        en arrière-plan.
                      </small>
                    </span>
                  </span>
                  <VisualSelect
                    value={audio.voice}
                    onChange={(event) => selectVoice(event.target.value)} aria-label="Voix du partenaire"
                  >
                    {AVAILABLE_VOICES.filter(
                      (item) => item.id !== "chatterbox-turbo-en",
                    ).map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name} · {item.accent}
                        {item.engine === "chatterbox"
                          ? " · Haute qualité"
                          : item.engine === "piper"
                            ? " · Instantané local"
                            : " · Rapide"}
                      </option>
                    ))}
                  </VisualSelect>
                </label>
                <label>
                  <span>
                    <AudioLines size={15} />
                    <span>
                      <b>Vitesse de lecture</b>
                      <small>
                        Appliquée aux réponses et aux phrases d’entraînement.
                      </small>
                    </span>
                  </span>
                  <VisualSelect
                    value={audio.speed}
                    onChange={(event) =>
                      setAudio(
                        saveAudioSettings({
                          speed: Number(event.target.value),
                        }),
                      )
                    } aria-label="Vitesse de lecture"
                  >
                    {SPEED_OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label} · {option.description}
                      </option>
                    ))}
                  </VisualSelect>
                </label>
                <label>
                  <span>
                    <Mic2 size={15} />
                    <span>
                      <b>Modèle de transcription</b>
                      <small>Transforme votre réponse orale en texte.</small>
                    </span>
                  </span>
                  <VisualSelect
                    value={asr.model}
                    onChange={(event) => {
                      const selected = AVAILABLE_ASR_MODELS.find(
                        (item) => item.id === event.target.value,
                      );
                      if (selected)
                        setAsr(
                          saveAsrSettings({
                            engine: selected.engine,
                            model: selected.id,
                          }),
                        );
                    }} aria-label="Modèle de transcription"
                  >
                    {AVAILABLE_ASR_MODELS.map((item) => (
                      <option key={item.id} value={item.id}>
                        {item.name}
                      </option>
                    ))}
                  </VisualSelect>
                </label>
              </section>
              <section className="speaking-device-choice">
                <div>
                  <Cpu size={15} />
                  <span>
                    <b>Processeur d’inférence</b>
                    <small>
                      GPU utilise explicitement CUDA pour les modèles locaux.
                    </small>
                  </span>
                </div>
                <div>
                  {(["gpu", "auto", "cpu"] as const).map((device) => (
                    <button
                      type="button"
                      className={asr.device === device ? "active" : ""}
                      key={device}
                      onClick={() => setAsr(saveAsrSettings({ device }))}
                    >
                      {device === "gpu"
                        ? "GPU · CUDA"
                        : device === "auto"
                          ? "Automatique"
                          : "CPU"}
                    </button>
                  ))}
                </div>
              </section>
              <SpeechHardwareStatus />
              <Link href="/settings">
                <AudioLines size={14} /> Ouvrir tous les réglages audio
              </Link>
            </div>,
            document.body,
          )
        : null}
      {tooltipPosition && typeof document !== "undefined"
        ? createPortal(
            <div
              className="app-tooltip-bubble"
              role="tooltip"
              style={{
                position: "fixed",
                top: tooltipPosition.top,
                left: tooltipPosition.left,
                zIndex: 1200,
              }}
            >
              Audio et voix
            </div>,
            document.body,
          )
        : null}
    </div>
  );
}
