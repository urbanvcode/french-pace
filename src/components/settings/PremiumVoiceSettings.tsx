"use client";

import { useCallback, useEffect, useState } from "react";
import ChoiceCards from "@/components/ui/ChoiceCards";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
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

/**
 * Everything about the premium voice that is not part of listening to something: the voice a new
 * recording starts on, the credits left, and how a version is prepared. The learner flow itself
 * stays short and only shows the cost of one version before asking.
 */
export default function PremiumVoiceSettings() {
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
    <Surface
      as="section"
      className={`settings-option-section ${s.section}`}
      aria-labelledby="premium-voice-title"
      data-premium-voice-settings
    >
      <header className={s.head}>
        <span className={s.mark} aria-hidden="true">
          <PremiumVoiceIcon size={iconSize.lg} />
        </span>
        <div>
          <h3 id="premium-voice-title">{PREMIUM_VOICE_NAME}</h3>
          <p className="small muted">
            Une voix expressive et payante, pour le texte principal d’une
            activité ou d’une leçon. Toutes les autres voix de l’application
            restent gratuites. Rien n’est dépensé sans votre confirmation.
          </p>
        </div>
      </header>

      <ChoiceCards<VoiceDefault>
        label="Voix proposée en premier"
        value={voiceDefault}
        onChange={setVoiceDefault}
        options={[
          {
            value: "free",
            label: "Voix gratuite",
            detail: "La voix de l’application, sans crédit. C’est le réglage de départ.",
            icon: <ListenIcon size={iconSize.md} />,
          },
          {
            value: "premium",
            label: PREMIUM_VOICE_NAME,
            detail: "Proposée en premier, mais son coût est toujours montré puis confirmé.",
            icon: <PremiumVoiceIcon size={iconSize.md} />,
          },
        ]}
      />
      <p className={`small muted ${s.hint}`}>
        Sur chaque activité ou leçon, vous pouvez choisir l’autre voix.
      </p>

      <div className={s.account} aria-label="Compte de la voix premium">
        <div className={s.accountText}>
          <strong>Crédits</strong>
          {loading ? (
            <span role="status" className={s.accountLine}>
              <LoadingIcon size={iconSize.sm} className="motion-turn" aria-hidden="true" />
              Lecture du compte…
            </span>
          ) : account?.configured ? (
            <span className={s.accountLine}>
              {typeof account.remaining === "number"
                ? `${creditsWord(account.remaining)} disponibles`
                : "Compte connecté"}
            </span>
          ) : (
            <span className={s.accountLine}>
              {problem || "Aucun compte connecté pour le moment."}
            </span>
          )}
        </div>
        <div className={s.accountActions}>
          <ControlButton
            variant="icon"
            tooltip="Actualiser les crédits"
            disabled={loading}
            onClick={() => void check()}
          >
            <RefreshIcon size={iconSize.md} />
          </ControlButton>
          {!account?.configured && !loading && (
            <ControlLink
              href="/settings?tab=ai"
              size="comfortable"
              variant="secondary"
              icon={<SettingsIcon size={iconSize.sm} />}
            >
              Connecter un compte
            </ControlLink>
          )}
        </div>
      </div>

      <div className={s.how}>
        <h4>Comment une version est préparée</h4>
        <ol>
          <li>
            <strong>Interprétation.</strong> Le réalisateur vocal (une IA) lit
            le dialogue et ajoute des indications de jeu : émotion, rythme,
            pauses. Les paroles ne sont jamais modifiées.
          </li>
          <li>
            <strong>Coût.</strong> Le nombre de crédits est calculé avant tout
            envoi et affiché en toutes lettres. Il ne coûte rien.
          </li>
          <li>
            <strong>Audio.</strong> Après votre confirmation seulement, la voix
            premium enregistre le texte, bloc par bloc. Un bloc terminé est
            conservé et n’est jamais payé deux fois.
          </li>
        </ol>
        <p className="small muted">
          <AiIcon size={iconSize.sm} aria-hidden="true" /> Si une version
          s’arrête, la reprise vous dit d’abord ce qu’elle coûterait, et
          signale un bloc qui pourrait être payé une seconde fois.
        </p>
      </div>

      <ControlLink
        href="/settings/audio-lab"
        size="comfortable"
        icon={<ListenIcon size={iconSize.sm} />}
        className={s.lab}
      >
        Comparer les voix dans l’atelier
      </ControlLink>
    </Surface>
  );
}
