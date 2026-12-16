// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import Popover from "@/components/ui/Popover";
import VisualSelect from "@/components/ui/VisualSelect";
import t from "@/components/ui/Type.module.css";
import {
  CloseIcon,
  ListenIcon,
  OptionsIcon,
  SettingsIcon,
  SpeedIcon,
  iconSize,
} from "@/components/ui/icons";
import {
  AVAILABLE_VOICES,
  DEFAULT_AUDIO_SETTINGS,
  SPEED_OPTIONS,
  buildAudioUrl,
  getAudioSettings,
  saveAudioSettings,
  stopFrenchAudio,
  subscribeAudioSettings,
} from "@/lib/audioSettings";
import s from "./SpeakingAudioMenu.module.css";

/**
 * « Audio et voix » (12.8): the partner's voice and the playback speed for speaking, in the shared
 * popover. A labelled pill on the lessons' bar, or a round icon (`iconOnly`) in the conversation.
 */
export default function SpeakingAudioMenu({
  iconOnly = false,
}: {
  iconOnly?: boolean;
}) {
  const [audio, setAudio] = useState(DEFAULT_AUDIO_SETTINGS);

  useEffect(() => {
    setAudio(getAudioSettings());
    return subscribeAudioSettings(setAudio);
  }, []);

  const voice = AVAILABLE_VOICES.find((item) => item.id === audio.voice);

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

  return (
    <Popover
      label="Audio et voix"
      className={s.popover}
      trigger={(props) =>
        iconOnly ? (
          <ControlButton {...props} variant="icon" tooltip="Audio et voix">
            <OptionsIcon size={iconSize.md} />
          </ControlButton>
        ) : (
          <ControlButton
            {...props}
            size="row"
            aria-label="Audio et voix"
            icon={<OptionsIcon size={iconSize.md} />}
          >
            Audio et voix
            <span className={s.voiceName}>{voice?.name || "Voix"}</span>
          </ControlButton>
        )
      }
    >
      {(close) => (
        <div className={s.body}>
          <div className={s.head}>
            <span className={s.headText}>
              <h3 className={t.panelTitle}>Audio et voix</h3>
              <span className={t.meta}>
                Pour Conversation, Épreuves et Prononciation. La transcription se règle dans Réglages.
              </span>
            </span>
            <ControlButton variant="icon" tooltip="Fermer" onClick={close}>
              <CloseIcon size={iconSize.md} />
            </ControlButton>
          </div>
          <label className={s.field}>
            <span className={s.fieldName}>
              <ListenIcon size={iconSize.md} aria-hidden="true" />
              <span>
                <span className={t.label}>Voix du partenaire</span>
                <span className={`${t.meta} ${s.block}`}>Appliquée tout de suite, préparée en arrière-plan.</span>
              </span>
            </span>
            <VisualSelect
              value={audio.voice}
              onChange={(event) => selectVoice(event.target.value)}
              aria-label="Voix du partenaire"
            >
              {AVAILABLE_VOICES.filter(
                (item) => item.id !== "chatterbox-turbo-en",
              ).map((item) => (
                <option key={item.id} value={item.id}>
                  {item.name} · {item.accent}
                  {item.engine === "chatterbox"
                    ? " · Haute qualité"
                    : item.engine === "piper"
                      ? " · Instantanée"
                      : " · Rapide"}
                </option>
              ))}
            </VisualSelect>
          </label>
          <label className={s.field}>
            <span className={s.fieldName}>
              <SpeedIcon size={iconSize.md} aria-hidden="true" />
              <span>
                <span className={t.label}>Vitesse de lecture</span>
                <span className={`${t.meta} ${s.block}`}>Pour les réponses et les phrases d’entraînement.</span>
              </span>
            </span>
            <VisualSelect
              value={audio.speed}
              onChange={(event) =>
                setAudio(saveAudioSettings({ speed: Number(event.target.value) }))
              }
              aria-label="Vitesse de lecture"
            >
              {SPEED_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label} · {option.description}
                </option>
              ))}
            </VisualSelect>
          </label>
          <ControlLink href="/settings" variant="quiet" size="row" icon={<SettingsIcon size={iconSize.md} />}>
            Tous les réglages audio
          </ControlLink>
        </div>
      )}
    </Popover>
  );
}
