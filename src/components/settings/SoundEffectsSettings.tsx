// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Slider from "@/components/ui/Slider";
import Toggle from "@/components/ui/Toggle";
import { ListenIcon, NoticeIcon, PlayIcon, iconSize } from "@/components/ui/icons";
import s from "./SoundEffectsSettings.module.css";
import {
  DEFAULT_SOUND_PREFS,
  SOUND_GROUPS,
  SOUND_PREFS_EVENT,
  playSound,
  readSoundPrefs,
  saveSoundPrefs,
  type SoundGroup,
  type SoundId,
  type SoundPrefs,
} from "@/lib/sound-effects";

type Words = { fr: string; en: string };
const GROUP_NAMES: Record<SoundGroup, Words> = {
  answers: { fr: "Réponses", en: "Answers" },
  wins: { fr: "Réussites", en: "Wins" },
  alerts: { fr: "Alertes", en: "Alerts" },
  moves: { fr: "Gestes", en: "Moves" },
};
export const SOUND_NAMES: Record<SoundId, Words> = {
  right: { fr: "Bonne réponse", en: "Right answer" },
  wrong: { fr: "Mauvaise réponse", en: "Wrong answer" },
  "activity-done": { fr: "Activité terminée", en: "Activity finished" },
  streak: { fr: "Série gardée", en: "Streak kept" },
  badge: { fr: "Badge gagné", en: "Badge won" },
  defi: { fr: "Défi du jour réussi", en: "Daily challenge done" },
  revanche: { fr: "Point battu dans La Revanche", en: "Point beaten in La Revanche" },
  shield: { fr: "Bouclier utilisé", en: "Shield used" },
  "plan-ready": { fr: "Programme prêt", en: "Plan ready" },
  "ai-ready": { fr: "Préparation prête", en: "Preparation ready" },
  notification: { fr: "Nouvelle notification", en: "New notification" },
  "exam-minute": { fr: "Examen : dernière minute", en: "Exam: last minute" },
  "card-deal": { fr: "Carte distribuée", en: "Card dealt" },
  "word-place": { fr: "Mot placé", en: "Word placed" },
  "word-save": { fr: "Mot enregistré", en: "Word saved" },
  step: { fr: "Étape suivante", en: "Next step" },
  welcome: { fr: "Accueil", en: "Welcome" },
};

/** Keeps a component in step with the sound preferences, wherever they change. */
export function useSoundPrefs() {
  const [prefs, setPrefs] = useState<SoundPrefs>(DEFAULT_SOUND_PREFS);
  useEffect(() => {
    setPrefs(readSoundPrefs());
    const sync = () => setPrefs(readSoundPrefs());
    window.addEventListener(SOUND_PREFS_EVENT, sync);
    window.addEventListener("storage", sync);
    return () => {
      window.removeEventListener(SOUND_PREFS_EVENT, sync);
      window.removeEventListener("storage", sync);
    };
  }, []);
  return prefs;
}

const pct = (value: number) => `${Math.round(value * 100) || 0} %`;

/** Réglages › Audio › Sons de l'interface: on or off, two levels, and each sound on its own. */
export default function SoundEffectsSettings({ en }: { en: boolean }) {
  const prefs = useSoundPrefs();
  const t = (words: Words) => (en ? words.en : words.fr);
  const [volume, setVolume] = useState(prefs.volume);
  const [alertVolume, setAlertVolume] = useState(prefs.notificationVolume);
  useEffect(() => {
    setVolume(prefs.volume);
    setAlertVolume(prefs.notificationVolume);
  }, [prefs.volume, prefs.notificationVolume]);
  return (
    <SettingsPanel
      icon={<ListenIcon size={iconSize.md} aria-hidden="true" />}
      title={en ? "Interface sounds" : "Sons de l’interface"}
      meta={
        en
          ? "Short sounds for answers, wins and alerts. They never play during listening, voices or recording."
          : "De courts sons pour les réponses, les réussites et les alertes. Jamais pendant une écoute, une voix ou un enregistrement."
      }
      data-sound-settings
    >
      <Toggle
        layout="row"
        label={en ? "Play interface sounds" : "Jouer les sons de l’interface"}
        hint={en ? "Also in Profil, beside the theme." : "Aussi dans Profil, à côté du thème."}
        checked={prefs.enabled}
        onChange={(event) => saveSoundPrefs({ enabled: event.target.checked })}
        data-sound-enabled
      />
      <SettingRow stack icon={<ListenIcon size={iconSize.md} aria-hidden="true" />} data-sound-volume>
        <Slider
          label={en ? "Sound level" : "Volume des sons"}
          valueLabel={pct(volume)}
          value={volume}
          disabled={!prefs.enabled}
          onChange={setVolume}
          onCommit={(next) => {
            saveSoundPrefs({ volume: next });
            playSound("right", { force: true });
          }}
        />
      </SettingRow>
      <SettingRow stack icon={<NoticeIcon size={iconSize.md} aria-hidden="true" />} data-sound-alert-volume>
        <Slider
          label={en ? "Notification and alert level" : "Volume des notifications et alertes"}
          valueLabel={pct(alertVolume)}
          value={alertVolume}
          disabled={!prefs.enabled}
          onChange={setAlertVolume}
          onCommit={(next) => {
            saveSoundPrefs({ notificationVolume: next });
            playSound("notification", { force: true });
          }}
        />
      </SettingRow>
      {(Object.keys(SOUND_GROUPS) as SoundGroup[]).map((group) => (
        <SettingRow key={group} stack label={t(GROUP_NAMES[group])} data-sound-group={group}>
          <div className={s.grid}>
          {SOUND_GROUPS[group].map((id) => (
            <span key={id} className={s.item} data-sound-row={id}>
              <ControlButton
                variant="icon"
                size="row"
                tooltip={en ? `Listen: ${SOUND_NAMES[id].en}` : `Écouter : ${SOUND_NAMES[id].fr}`}
                aria-label={en ? `Listen: ${SOUND_NAMES[id].en}` : `Écouter : ${SOUND_NAMES[id].fr}`}
                onClick={() => playSound(id, { force: true })}
              >
                <PlayIcon size={iconSize.sm} />
              </ControlButton>
              <Toggle
                layout="row"
                label={t(SOUND_NAMES[id])}
                checked={!prefs.off[id]}
                disabled={!prefs.enabled}
                onChange={(event) => saveSoundPrefs({ off: { ...readSoundPrefs().off, [id]: !event.target.checked } })}
              />
            </span>
          ))}
          </div>
        </SettingRow>
      ))}
    </SettingsPanel>
  );
}
