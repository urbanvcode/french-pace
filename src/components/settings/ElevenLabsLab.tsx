"use client";

import { PREMIUM_STABILITY, PREMIUM_VOICE } from "@/lib/audio/config";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  Check,
  CheckCircle2,
  Eye,
  EyeOff,
  KeyRound,
  LoaderCircle,
  RefreshCw,
  Save,
  Search,
  Unplug,
  Wallet,
  Library,
} from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import type { LabScenario } from "@/lib/audio-lab";
import type {
  ElevenLabAccount,
  ElevenLabConfig,
  ElevenLabQuote,
} from "@/lib/audio-lab-elevenlabs";
import s from "./AudioLab.module.css";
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
  const [quote, setQuote] = useState<ElevenLabQuote | null>(null);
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
    <section className={s.section} aria-label="Connexion ElevenLabs">
      <div className={s.sectionHeading}>
        <div>
          <span className={s.eyebrow}>ELEVENLABS · CONNEXION PRIVÉE</span>
          <h2>Des voix françaises, un dialogue complet</h2>
          <p>
            Eleven v4 · voix fixe par personnage · balises motivées par la scène
          </p>
        </div>
        <div className={s.iconRow}>
          <TooltipButton
            className={s.icon}
            tooltip="Vérifier les voix et les crédits"
            aria-label="Vérifier ElevenLabs"
            disabled={busy}
            onClick={() => void refresh()}
          >
            <RefreshCw size={19} />
          </TooltipButton>
          {account.configured && (
            <>
              <TooltipButton
                className={s.icon}
                tooltip="Remplacer la clé"
                aria-label="Remplacer la clé ElevenLabs"
                onClick={() => setEditing((value) => !value)}
              >
                <KeyRound size={19} />
              </TooltipButton>
              <TooltipButton
                className={s.icon}
                tooltip="Déconnecter ElevenLabs"
                aria-label="Déconnecter ElevenLabs"
                disabled={busy}
                onClick={() => void remove()}
              >
                <Unplug size={19} />
              </TooltipButton>
            </>
          )}
        </div>
      </div>
      {(!account.configured || editing) && (
        <form
          className={e.keyForm}
          onSubmit={(event) => {
            event.preventDefault();
            void save();
          }}
        >
          <label className={e.keyLabel}>
            Clé API ElevenLabs
            <div className={e.secret}>
              <input
                type={visible ? "text" : "password"}
                aria-label="Clé API ElevenLabs"
                autoComplete="off"
                spellCheck={false}
                value={key}
                onChange={(event) => setKey(event.target.value)}
                placeholder="sk_…"
                disabled={busy}
              />
              <TooltipButton
                type="button"
                className={s.icon}
                tooltip={visible ? "Masquer la clé" : "Afficher la clé"}
                aria-label={visible ? "Masquer la clé" : "Afficher la clé"}
                onClick={() => setVisible((value) => !value)}
              >
                {visible ? <EyeOff size={18} /> : <Eye size={18} />}
              </TooltipButton>
            </div>
          </label>
          <TooltipButton
            type="submit"
            className={`${s.icon} ${s.primary}`}
            tooltip="Enregistrer et vérifier la connexion"
            aria-label="Enregistrer la clé ElevenLabs"
            disabled={busy || key.trim().length < 8}
          >
            <Save size={20} />
          </TooltipButton>
          <p className={e.help}>
            Enregistrée dans la configuration locale du serveur, jamais renvoyée
            après sauvegarde. Aucun redémarrage nécessaire. Accès : Text to
            Speech, Voices (Read), Models et User. Un plafond de clé de 2 000
            crédits convient pour ce test.
          </p>
        </form>
      )}
      {busy && (
        <p className={e.status} role="status">
          <LoaderCircle className={s.spinning} size={17} /> Vérification du
          compte, des voix et du tarif…
        </p>
      )}
      {!busy && message && (
        <p className={e.status} role="status">
          <CheckCircle2 size={17} />
          {message}
        </p>
      )}
      {error && (
        <p className={s.error} role="alert">
          {error}
        </p>
      )}
      {account.configured && (
        <>
          <div className={e.balance}>
            <Wallet size={21} />
            <strong>
              {account.remaining?.toLocaleString("fr-FR")} crédits disponibles
            </strong>
            <span>
              {hasV4
                ? "Eleven v4 disponible"
                : "Eleven v4 non disponible sur ce compte"}
            </span>
          </div>
          <label className={e.search}>
            <Search size={18} />
            <input
              aria-label="Rechercher une voix française"
              placeholder="Rechercher une voix française…"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
            />
          </label>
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
                <div key={speaker.id}>
                  <h3>
                    {speaker.name}{" "}
                    <small>
                      {speaker.gender === "female"
                        ? "Voix féminine"
                        : "Voix masculine"}
                    </small>
                  </h3>
                  <TooltipButton
                    className={s.icon}
                    tooltip="Parcourir toutes les voix françaises"
                    aria-label={`Parcourir les voix pour ${speaker.name}`}
                    onClick={() => setBrowsing(speaker.id)}
                  >
                    <Library size={19} />
                  </TooltipButton>
                  {shown.map((voice) => (
                    <div className={e.voiceRow} key={voice.id}>
                      <button
                        type="button"
                        key={voice.id}
                        className={`${e.voice} ${voices[speaker.id] === voice.id ? s.chosen : ""}`}
                        aria-pressed={voices[speaker.id] === voice.id}
                        onClick={() =>
                          setVoices((current) => ({
                            ...current,
                            [speaker.id]: voice.id,
                          }))
                        }
                      >
                        <span>
                          <strong>{voice.name}</strong>
                          <small>
                            Français ·{" "}
                            {voice.accent || "accent à vérifier à l’écoute"}
                          </small>
                        </span>
                        {voices[speaker.id] === voice.id && <Check size={17} />}
                      </button>
                      <ElevenVoicePreview
                        url={voice.preview}
                        name={voice.name}
                      />
                    </div>
                  ))}
                  {!options.length && (
                    <p className={e.help}>
                      Aucune voix française correspondante. Ajoutez une voix
                      dans votre compte ElevenLabs, puis actualisez.
                    </p>
                  )}
                </div>
              );
            })}
          </div>
          {browsing && (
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
          <div className={e.settings}>
            <div>
              <h3>Interprétation</h3>
              <div className={s.iconRow}>
                {(
                  [
                    { value: PREMIUM_STABILITY.natural, label: "Naturelle" },
                    { value: PREMIUM_STABILITY.steady, label: "Stable" },
                  ] as const
                ).map((option) => (
                  <button
                    type="button"
                    key={option.value}
                    className={`${e.pill} ${stability === option.value ? s.chosen : ""}`}
                    aria-pressed={stability === option.value}
                    onClick={() => setStability(option.value)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </div>
            <label className={e.keyLabel}>
              Plafond estimé par essai
              <input
                type="number"
                min={1}
                max={2000}
                value={maxCredits}
                onChange={(event) => setMaxCredits(Number(event.target.value))}
              />
            </label>
            <TooltipButton
              className={s.icon}
              tooltip="Estimer les crédits sans générer d’audio"
              aria-label="Estimer les crédits ElevenLabs"
              disabled={busy || !hasV4}
              onClick={() => void estimate()}
            >
              <Wallet size={22} />
            </TooltipButton>
          </div>
          {quote && (
            <div className={e.quote} role="status">
              <strong>
                ≈ {quote.estimatedCredits} crédits · {quote.characters}{" "}
                caractères
              </strong>
              <p>
                Utilisez la carte ElevenLabs puis le bouton de génération
                ci-dessous. Aucun nouvel essai payant automatique. Le débit réel
                est déterminé par ElevenLabs ; le plafond de votre clé reste la
                limite de facturation.
              </p>
              <details>
                <summary>Texte envoyé et balises</summary>
                {quote.inputs.map((input, index) => (
                  <p key={index}>
                    <b>
                      {
                        scenario.speakers.find(
                          (speaker) =>
                            speaker.id === scenario.turns[index].speakerId,
                        )?.name
                      }
                    </b>{" "}
                    {input.text}
                    {quote.cues
                      .filter((cue) => cue.turn === index)
                      .map((cue, i) => (
                        <small key={i} className={e.reason}>
                          {cue.reason}
                        </small>
                      ))}
                  </p>
                ))}
              </details>
            </div>
          )}
        </>
      )}
    </section>
  );
}
