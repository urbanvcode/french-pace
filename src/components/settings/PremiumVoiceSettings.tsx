// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useState } from "react";
import ChoiceCards from "@/components/ui/ChoiceCards";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import {
  AiIcon,
  ListenIcon,
  LoadingIcon,
  PremiumVoiceIcon,
  RefreshIcon,
  SettingsIcon,
  iconSize,
} from "@/components/ui/icons";
import type { ElevenLabAccount } from "@/lib/audio-lab-elevenlabs";
import {
  PREMIUM_VOICE_NAME,
  creditsWord,
  type VoiceDefault,
} from "@/lib/audio/premium-flow";
import { useVoiceDefault } from "@/lib/use-voice-default";
import s from "./PremiumVoiceSettings.module.css";
import { useSettingsLanguage } from "./useSettingsLanguage";

/**
 * Everything about the premium voice that is not part of listening to something: the voice a new
 * recording starts on, the credits left, and how a version is prepared. The learner flow itself
 * stays short and only shows the cost of one version before asking.
 */
export default function PremiumVoiceSettings() {
  const en = useSettingsLanguage() === "en";
  const [voiceDefault, setVoiceDefault] = useVoiceDefault();
  const [account, setAccount] = useState<ElevenLabAccount | null>(null);
  const [problem, setProblem] = useState("");
  const [loading, setLoading] = useState(true);

  const check = useCallback(async () => {
    setLoading(true);
    setProblem("");
    try {
      const response = await fetch("/api/audio-lab/elevenlabs", {
        cache: "no-store",
      });
      const data = await response.json().catch(() => ({}));
      if (!response.ok)
        throw new Error(data.error || "Le compte n’a pas pu être lu.");
      setAccount(data);
    } catch (error) {
      setAccount(null);
      setProblem(
        error instanceof Error ? error.message : "Le compte n’a pas pu être lu.",
      );
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    void check();
  }, [check]);

  return (
    <SettingsPanel
      icon={<PremiumVoiceIcon size={iconSize.md} />}
      title={PREMIUM_VOICE_NAME}
      meta={en ? "An expressive, paid voice. Nothing is spent without your consent." : "Une voix expressive et payante. Rien n’est dépensé sans votre accord."}
      data-premium-voice-settings
    >
      <SettingRow stack meta={en ? "On each activity or lesson, you can pick the other voice." : "Sur chaque activité ou leçon, vous pouvez choisir l’autre voix."}>
        <ChoiceCards<VoiceDefault>
          label={en ? "Voice offered first" : "Voix proposée en premier"}
          value={voiceDefault}
          onChange={setVoiceDefault}
          options={[
            {
              value: "free",
              label: en ? "Free voice" : "Voix gratuite",
              detail: en ? "The app’s voice, with no credits. The starting setting." : "La voix de l’application, sans crédit. C’est le réglage de départ.",
              icon: <ListenIcon size={iconSize.md} />,
            },
            {
              value: "premium",
              label: PREMIUM_VOICE_NAME,
              detail: en ? "Offered first, but its cost is always shown, then confirmed." : "Proposée en premier, mais son coût est toujours montré puis confirmé.",
              icon: <PremiumVoiceIcon size={iconSize.md} />,
            },
          ]}
        />
      </SettingRow>
      <SettingRow
        label={en ? "Credits" : "Crédits"}
        meta={
          loading ? (
            <span role="status" className={s.line}>
              <LoadingIcon size={iconSize.sm} className="motion-turn" aria-hidden="true" />
              {en ? "Reading the account…" : "Lecture du compte…"}
            </span>
          ) : account?.configured ? (
            typeof account.remaining === "number"
              ? en
                ? `${account.remaining.toLocaleString("en-US")} credits available`
                : `${creditsWord(account.remaining)} disponibles`
              : en
                ? "Account connected"
                : "Compte connecté"
          ) : (
            problem
              ? en
                ? "The account couldn’t be read."
                : problem
              : en
                ? "No account connected yet."
                : "Aucun compte connecté pour le moment."
          )
        }
        control={
          <>
            <ControlButton variant="icon" size="row" tooltip={en ? "Refresh credits" : "Actualiser les crédits"} disabled={loading} onClick={() => void check()}>
              <RefreshIcon size={iconSize.md} />
            </ControlButton>
            {!account?.configured && !loading && (
              <ControlLink href="/settings?tab=ai" variant="secondary" icon={<SettingsIcon size={iconSize.sm} />}>
                {en ? "Connect an account" : "Connecter un compte"}
              </ControlLink>
            )}
          </>
        }
      />
      <SettingRow
        stack
        label={en ? "How a version is prepared" : "Comment une version est préparée"}
        meta={
          <span className={s.line}>
            <AiIcon size={iconSize.sm} aria-hidden="true" />
            {en
              ? "If a version stops, resuming first tells you what it would cost, and flags a block that could be paid twice."
              : "Si une version s’arrête, la reprise vous dit d’abord ce qu’elle coûterait, et signale un bloc qui pourrait être payé une seconde fois."}
          </span>
        }
      >
        <ol className={s.steps}>
          {(en
            ? [
                ["Interpretation.", "The voice director (an AI) reads the dialogue and adds acting cues: emotion, pace, pauses. The words are never changed."],
                ["Cost.", "The number of credits is worked out before anything is sent, and shown in full. That step is free."],
                ["Audio.", "Only after you confirm does the premium voice record the text, block by block. A finished block is kept and never paid twice."],
              ]
            : [
                ["Interprétation.", "Le réalisateur vocal (une IA) lit le dialogue et ajoute des indications de jeu : émotion, rythme, pauses. Les paroles ne sont jamais modifiées."],
                ["Coût.", "Le nombre de crédits est calculé avant tout envoi et affiché en toutes lettres. Il ne coûte rien."],
                ["Audio.", "Après votre confirmation seulement, la voix premium enregistre le texte, bloc par bloc. Un bloc terminé est conservé et n’est jamais payé deux fois."],
              ]
          ).map(([step, text]) => (
            <li key={step}>
              <span className={s.step}>{step}</span> {text}
            </li>
          ))}
        </ol>
      </SettingRow>
    </SettingsPanel>
  );
}
