// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { PREMIUM_STABILITY, PREMIUM_VOICE } from "@/lib/audio/config";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import { LoadingRow } from "@/components/ui/Progress";
import SearchField from "@/components/ui/SearchField";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Slider from "@/components/ui/Slider";
import SurfaceButton from "@/components/ui/SurfaceButton";
import Tabs from "@/components/ui/Tabs";
import TextField from "@/components/ui/TextField";
import {
  ConcealIcon,
  CreditsIcon,
  DisclosureIcon,
  KeyIcon,
  LibraryIcon,
  OfflineIcon,
  PremiumVoiceIcon,
  RefreshIcon,
  RevealIcon,
  SaveIcon,
  SelectedIcon,
  iconSize,
} from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";
import type { LabScenario } from "@/lib/audio-lab";
import {
  frenchAccentName,
  type ElevenLabAccount,
  type ElevenLabConfig,
  type ElevenLabQuote,
} from "@/lib/audio-lab-elevenlabs";
import e from "./ElevenLabsLab.module.css";
import ElevenVoicePreview from "./ElevenVoicePreview";
import ElevenVoiceBrowser from "./ElevenVoiceBrowser";

async function request(url: string, body?: unknown, method = "POST") {
  const response = await fetch(
    url,
    body === undefined
      ? { cache: "no-store" }
      : {
          method,
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(body),
        },
  );
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Connexion impossible.");
  return data;
}

const STABILITY = [
  { id: "natural", value: PREMIUM_STABILITY.natural, label: "Naturelle" },
  { id: "steady", value: PREMIUM_STABILITY.steady, label: "Stable" },
] as const;

/**
 * The audio lab's ElevenLabs connection (12.10b): one panel. The key (never shown again once saved),
 * the account's credits, a French voice for each character with its existing sample, the
 * interpretation and the estimate. Connecting and estimating are free; nothing here synthesises.
 */
export default function ElevenLabsLab({
  scenario,
  onReady,
}: {
  scenario: LabScenario;
  onReady: (config: ElevenLabConfig | null, credits?: number) => void;
}) {
  const [account, setAccount] = useState<ElevenLabAccount>({
    configured: false,
  });
  const [key, setKey] = useState(""),
    [visible, setVisible] = useState(false),
    [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [error, setError] = useState("");
  const [voices, setVoices] = useState<Record<string, string>>({}),
    [search, setSearch] = useState("");
  const [stability, setStability] = useState<ElevenLabConfig["stability"]>(PREMIUM_STABILITY.natural),
    [maxCredits, setMaxCredits] = useState(1000);
  const [quote, setQuote] = useState<ElevenLabQuote | null>(null),
    [showInputs, setShowInputs] = useState(false);
  const [browsing, setBrowsing] = useState<string | null>(null);
  const quoteRequest = useRef(0);
  useEffect(() => setBrowsing(null), [scenario.id]);
  const config = useMemo<ElevenLabConfig>(
    () => ({ modelId: PREMIUM_VOICE.modelId, voices, stability, maxCredits }),
    [voices, stability, maxCredits],
  );
  const refresh = useCallback(async () => {
    setBusy(true);
    setError("");
    setQuote(null);
    onReady(null);
    try {
      const result: ElevenLabAccount = await request(
        "/api/audio-lab/elevenlabs",
      );
      setAccount(result);
      if (result.configured) {
        setKey("");
        setVisible(false);
        setEditing(false);
      }
      setMessage(
        result.configured
          ? "Connexion vérifiée · voix et crédits actualisés · aucune synthèse facturée."
          : "Collez votre clé ici pour connecter l’atelier.",
      );
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Connexion impossible.",
      );
    } finally {
      setBusy(false);
    }
  }, [onReady]);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  useEffect(() => {
    quoteRequest.current++;
    setQuote(null);
    onReady(null);
  }, [config, scenario.id, onReady]);
  // Seed from verified French account voices; an explicit choice remains visible for every person.
  useEffect(() => {
    const available = account.voices || [];
    setVoices((current) => {
      const result: Record<string, string> = {},
        used = new Set<string>();
      for (const speaker of scenario.speakers) {
        const options = available.filter(
          (voice) => voice.language === "fr" && voice.gender === speaker.gender,
        );
        const chosen =
          options.find(
            (voice) => voice.id === current[speaker.id] && !used.has(voice.id),
          ) ||
          options.find(
            (voice) =>
              !used.has(voice.id) &&
              ["ucMmKRQbfDEYyb2IIGax", "jfEwztGDkpbpy89xeku6"].includes(
                voice.id,
              ),
          ) ||
          options.find((voice) => !used.has(voice.id));
        if (chosen) {
          result[speaker.id] = chosen.id;
          used.add(chosen.id);
        }
      }
      return JSON.stringify(result) === JSON.stringify(current)
        ? current
        : result;
    });
  }, [account, scenario]);
  async function save() {
    setBusy(true);
    setError("");
    onReady(null);
    setQuote(null);
    try {
      await request("/api/settings/keys", { provider: "elevenlabs", key });
      setKey("");
      setVisible(false);
      setEditing(false);
      await refresh();
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Clé non enregistrée.");
    } finally {
      setBusy(false);
    }
  }
  async function remove() {
    setBusy(true);
    setError("");
    onReady(null);
    setQuote(null);
    try {
      await request("/api/settings/keys", { provider: "elevenlabs" }, "DELETE");
      setAccount({ configured: false });
      setKey("");
      setMessage("Connexion supprimée. Les enregistrements sont conservés.");
    } catch {
      setError("Connexion non supprimée.");
    } finally {
      setBusy(false);
    }
  }
  async function estimate() {
    const requestId = ++quoteRequest.current;
    setBusy(true);
    setError("");
    setQuote(null);
    onReady(null);
    try {
      const result: ElevenLabQuote = await request(
        "/api/audio-lab/elevenlabs",
        { scenarioId: scenario.id, config },
      );
      if (requestId === quoteRequest.current) {
        setQuote(result);
        setShowInputs(false);
        onReady(config, result.estimatedCredits);
      }
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Estimation impossible.",
      );
    } finally {
      setBusy(false);
    }
  }
  const hasV4 = account.models?.some((model) => model.id === PREMIUM_VOICE.modelId);
  return (
    <SettingsPanel
      icon={<PremiumVoiceIcon size={iconSize.lg} />}
      title="Des voix françaises, un dialogue complet"
      meta="ElevenLabs · connexion privée · Eleven v4, une voix fixe par personnage, des balises motivées par la scène"
      className={e.panel}
      data-lab-panel="elevenlabs"
      actions={
        <ControlGroup aria-label="Connexion ElevenLabs">
          <ControlButton
            variant="icon"
            tooltip="Vérifier les voix et les crédits"
            aria-label="Vérifier ElevenLabs"
            disabled={busy}
            onClick={() => void refresh()}
          >
            <RefreshIcon size={iconSize.md} />
          </ControlButton>
          {account.configured && (
            <>
              <ControlButton
                variant="icon"
                tooltip="Remplacer la clé"
                aria-label="Remplacer la clé ElevenLabs"
                aria-pressed={editing}
                onClick={() => setEditing((value) => !value)}
              >
                <KeyIcon size={iconSize.md} />
              </ControlButton>
              <ControlButton
                variant="icon"
                danger
                tooltip="Déconnecter ElevenLabs"
                disabled={busy}
                onClick={() => void remove()}
              >
                <OfflineIcon size={iconSize.md} />
              </ControlButton>
            </>
          )}
        </ControlGroup>
      }
    >
      {(!account.configured || editing) && (
        <form
          className={`${e.keyForm} motion-fade-in`}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <TextField
            className={e.keyField}
            label="Clé API ElevenLabs"
            aria-label="Clé API ElevenLabs"
            type={visible ? "text" : "password"}
            autoComplete="off"
            spellCheck={false}
            value={key}
            onChange={(event) => setKey(event.target.value)}
            placeholder="sk_…"
            disabled={busy}
            hint="Enregistrée dans la configuration locale du serveur, jamais renvoyée après la sauvegarde, sans redémarrage. Accès nécessaires : synthèse vocale, lecture des voix, modèles et compte. Un plafond de 2 000 crédits sur la clé suffit pour ces essais."
            end={
              <ControlButton
                variant="icon"
                size="inline"
                tooltip={visible ? "Masquer la clé" : "Afficher la clé"}
                onClick={() => setVisible((value) => !value)}
              >
                {visible ? (
                  <ConcealIcon size={iconSize.sm} />
                ) : (
                  <RevealIcon size={iconSize.sm} />
                )}
              </ControlButton>
            }
          />
          <ControlButton
            type="submit"
            size="row"
            icon={<SaveIcon size={iconSize.md} />}
            aria-label="Enregistrer la clé ElevenLabs"
            tooltip="Enregistrer et vérifier la connexion"
            disabled={busy || key.trim().length < 8}
            className={e.keySave}
          >
            Enregistrer
          </ControlButton>
        </form>
      )}
      {(busy || message || error) && (
        <div className={e.statusRow}>
          {busy ? (
            <LoadingRow>Vérification du compte, des voix et du tarif…</LoadingRow>
          ) : (
            message && (
              <p role="status" className={`${t.meta} motion-fade-in`}>
                {message}
              </p>
            )
          )}
          {error && (
            <p role="alert" className={`${t.meta} ${e.error}`}>
              {error}
            </p>
          )}
        </div>
      )}
      {account.configured && (
        <SettingRow
          icon={<CreditsIcon size={iconSize.md} />}
          label={`${account.remaining?.toLocaleString("fr-FR")} crédits disponibles`}
          meta={
            hasV4
              ? "Eleven v4 disponible sur ce compte"
              : "Eleven v4 non disponible sur ce compte"
          }
        />
      )}
      {account.configured && (
        <div className={e.castRow}>
          <SearchField
            className={e.search}
            label="Rechercher une voix française"
            placeholder="Rechercher une voix française…"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
          />
          <div className={e.cast}>
            {scenario.speakers.map((speaker) => {
              const options = (account.voices || []).filter(
                (voice) =>
                  voice.language === "fr" &&
                  voice.gender === speaker.gender &&
                  (voice.name.toLowerCase().includes(search.toLowerCase()) ||
                    voice.id === voices[speaker.id]),
              );
              const shown = [...options].sort(
                (a, b) =>
                  Number(b.id === voices[speaker.id]) -
                  Number(a.id === voices[speaker.id]),
              );
              return (
                <div key={speaker.id} className={e.speaker}>
                  <div className={e.speakerHead}>
                    <h3 className={`${t.body} ${e.subTitle}`}>
                      {speaker.name}
                      <span className={t.meta}>
                        {speaker.gender === "female"
                          ? "Voix féminine"
                          : "Voix masculine"}
                      </span>
                    </h3>
                    <ControlButton
                      variant="icon"
                      tooltip="Parcourir toutes les voix françaises"
                      aria-label={`Parcourir les voix pour ${speaker.name}`}
                      aria-pressed={browsing === speaker.id}
                      onClick={() => setBrowsing(speaker.id)}
                    >
                      <LibraryIcon size={iconSize.md} />
                    </ControlButton>
                  </div>
                  <div
                    className={e.voices}
                    role="group"
                    aria-label={`Voix de ${speaker.name}`}
                  >
                    {shown.map((voice) => {
                      const chosen = voices[speaker.id] === voice.id;
                      return (
                        <div className={e.voiceRow} key={voice.id} data-chosen={chosen || undefined}>
                          <SurfaceButton
                            className={e.voice}
                            aria-pressed={chosen}
                            onClick={() =>
                              setVoices((current) => ({
                                ...current,
                                [speaker.id]: voice.id,
                              }))
                            }
                          >
                            <span className={e.voiceText}>
                              <span className={`${t.body} ${e.voiceName}`}>{voice.name}</span>
                              <span className={t.meta}>
                                Français · {frenchAccentName(voice.accent)}
                              </span>
                            </span>
                            {chosen && (
                              <SelectedIcon
                                size={iconSize.md}
                                className={`${e.tick} motion-mark`}
                                aria-hidden="true"
                              />
                            )}
                          </SurfaceButton>
                          <ElevenVoicePreview url={voice.preview} name={voice.name} />
                        </div>
                      );
                    })}
                    {!options.length && (
                      <p className={t.meta}>
                        Aucune voix française correspondante. Ajoutez une voix
                        dans votre compte ElevenLabs, puis actualisez.
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {account.configured && browsing && (
        <ElevenVoiceBrowser
          key={browsing}
          gender={
            scenario.speakers.find((speaker) => speaker.id === browsing)!
              .gender
          }
          onClose={() => setBrowsing(null)}
          onChoose={(voice) => {
            setAccount((current) => ({
              ...current,
              voices: [
                ...(current.voices || []).filter(
                  (item) => item.id !== voice.id,
                ),
                voice,
              ],
            }));
            setVoices((current) => ({ ...current, [browsing]: voice.id }));
          }}
        />
      )}
      {account.configured && (
        <div className={e.settings}>
          <div className={e.setting}>
            <span className={t.label}>
              Interprétation
            </span>
            <Tabs
              label="Interprétation"
              size="row"
              items={STABILITY.map((option) => ({ id: option.id, label: option.label }))}
              value={STABILITY.find((option) => option.value === stability)?.id ?? "natural"}
              onChange={(id) =>
                setStability(STABILITY.find((option) => option.id === id)!.value)
              }
            />
          </div>
          <Slider
            className={e.ceiling}
            label="Plafond estimé par essai"
            min={100}
            max={2000}
            step={100}
            value={maxCredits}
            valueLabel={`${maxCredits.toLocaleString("fr-FR")} crédits`}
            onChange={setMaxCredits}
          />
          <ControlButton
            size="row"
            icon={<CreditsIcon size={iconSize.md} />}
            tooltip="Estimer les crédits sans générer d’audio"
            aria-label="Estimer les crédits ElevenLabs"
            disabled={busy || !hasV4}
            onClick={() => void estimate()}
          >
            Estimer les crédits
          </ControlButton>
        </div>
      )}
      {account.configured && quote && (
        <div className={`${e.quote} motion-enter`} role="status">
          <span className={`${t.body} ${e.quoteFigure}`}>
            ≈ {quote.estimatedCredits} crédits · {quote.characters} caractères
          </span>
          <p className={t.meta}>
            Choisissez ElevenLabs parmi les moteurs, puis préparez les
            échantillons ci-dessous. Aucun essai payant ne part tout seul. Le
            débit réel est fixé par ElevenLabs ; le plafond de votre clé reste
            la limite de facturation.
          </p>
          <ControlButton
            variant="quiet"
            size="row"
            className={e.disclosure}
            aria-expanded={showInputs}
            icon={<DisclosureIcon size={iconSize.md} className={e.chevron} />}
            onClick={() => setShowInputs((value) => !value)}
          >
            Texte envoyé et balises
          </ControlButton>
          {showInputs && (
            <ol className={`${e.inputs} motion-unfold`}>
              {quote.inputs.map((input, index) => (
                <li key={index}>
                  <span className={`${t.label} ${e.inputSpeaker}`}>
                    {
                      scenario.speakers.find(
                        (speaker) =>
                          speaker.id === scenario.turns[index].speakerId,
                      )?.name
                    }
                  </span>
                  <span className={t.body}>{input.text}</span>
                  {quote.cues
                    .filter((cue) => cue.turn === index)
                    .map((cue, i) => (
                      <span key={i} className={t.meta}>
                        {cue.reason}
                      </span>
                    ))}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </SettingsPanel>
  );
}
