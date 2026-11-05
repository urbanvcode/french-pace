"use client";

import { Stethoscope } from "lucide-react";
import { DeleteIcon, RefreshIcon } from "@/components/ui/icons";
import { useSettingsLanguage } from "./useSettingsLanguage";
import { useCallback, useEffect, useState } from "react";
import SpeechHardwareStatus from "@/components/speaking/SpeechHardwareStatus";
import ControlButton from "@/components/ui/ControlButton";
import {
  AVAILABLE_ASR_MODELS,
  DEFAULT_ASR_SETTINGS,
  getAsrSettings,
  saveAsrSettings,
  subscribeAsrSettings,
} from "@/lib/audioSettings";
import {
  clearDiagnosticLog,
  readDiagnosticLog,
  type DiagnosticEntry,
} from "@/lib/diagnostic-log";

type TaskRow = {
  id: string;
  title: string;
  status: string;
  detail: string;
  error: string;
};

/** Technical details that learning screens no longer show. Nothing here is needed to study. */
const STATUS_FR: Record<string, string> = {
  queued: "en attente",
  processing: "en cours",
  paused: "en pause",
  pausing: "mise en pause",
  completed: "terminé",
  failed: "échoué",
  stopped: "arrêté",
  waiting_input: "réponse attendue",
};

export default function DiagnosticSettings() {
  const en = useSettingsLanguage() === "en";
  const [asr, setAsr] = useState(DEFAULT_ASR_SETTINGS);
  const [log, setLog] = useState<DiagnosticEntry[]>([]);
  const [tasks, setTasks] = useState<TaskRow[]>([]);
  const [loaded, setLoaded] = useState(false);

  const refresh = useCallback(async () => {
    setLog(readDiagnosticLog());
    try {
      const response = await fetch("/api/ai/queue", { cache: "no-store" });
      if (response.ok) {
        const data = await response.json();
        const rows: TaskRow[] = [
          ...(data.words ?? []).map((word: any) => ({
            id: word.id,
            title: word.saved?.french || word.word || "Mot",
            status: word.status,
            detail: "",
            error: word.error || "",
          })),
          ...(data.jobs ?? []).map((job: any) => ({
            id: job.id,
            title: job.label || "Tâche IA",
            status: job.status,
            detail: [job.provider, job.model, job.reasoning].filter(Boolean).join(" · "),
            error: job.error || "",
          })),
        ];
        setTasks(rows.slice(-20).reverse());
      }
    } catch {
      /* The list is optional. */
    }
    setLoaded(true);
  }, []);

  useEffect(() => {
    setAsr(getAsrSettings());
    const off = subscribeAsrSettings(setAsr);
    void refresh();
    return off;
  }, [refresh]);

  const model = AVAILABLE_ASR_MODELS.find((item) => item.id === asr.model);
  return (
    <div className="stack settings-content" data-testid="diagnostic-settings">
      <section className="panel stack settings-intro">
        <span className="eyebrow">
          <Stethoscope size={15} /> DIAGNOSTIC
        </span>
        <h2>Détails techniques</h2>
        <p className="muted">
          Ces informations servent à comprendre un problème. Les écrans d’apprentissage n’en ont pas besoin.
        </p>
      </section>

      <section className="panel stack">
        <h2>Reconnaissance vocale</h2>
        <SpeechHardwareStatus />
        <div className="row between align-center" style={{ flexWrap: "wrap", gap: "0.75rem" }}>
          <span>
            <strong>Processeur d’inférence</strong>
            <br />
            <small className="muted">GPU utilise explicitement CUDA pour les modèles locaux.</small>
          </span>
          <div className="row gap-sm" role="group" aria-label="Processeur d’inférence">
            {(["gpu", "auto", "cpu"] as const).map((device) => (
              <ControlButton
                key={device}
                aria-pressed={asr.device === device}
                onClick={() => setAsr(saveAsrSettings({ device }))}
              >
                {device === "gpu" ? "GPU · CUDA" : device === "auto" ? "Automatique" : "CPU"}
              </ControlButton>
            ))}
          </div>
        </div>
        <p className="small muted">
          Modèle de transcription actif : <b>{model?.name ?? asr.model}</b>. Il se change dans Réglages › Audio et voix.
        </p>
      </section>

      <section className="panel stack">
        <div className="row between align-center">
          <h2>Tâches IA récentes</h2>
          <ControlButton variant="icon" tooltip="Actualiser" aria-label="Actualiser" onClick={() => void refresh()}>
            <RefreshIcon size={15} />
          </ControlButton>
        </div>
        {loaded && tasks.length === 0 && <p className="small muted">Aucune tâche récente.</p>}
        <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {tasks.map((task) => (
            <li key={task.id}>
              <strong>{task.title}</strong> <span className="small muted">· {en ? task.status : STATUS_FR[task.status] ?? task.status}</span>
              {task.detail && <div className="small muted">{task.detail}</div>}
              {task.error && <pre className="small" style={{ whiteSpace: "pre-wrap" }}>{task.error}</pre>}
            </li>
          ))}
        </ul>
      </section>

      <section className="panel stack">
        <div className="row between align-center">
          <h2>Erreurs de requêtes</h2>
          <ControlButton
            variant="icon"
            tooltip="Effacer la liste"
            aria-label="Effacer la liste"
            onClick={() => {
              clearDiagnosticLog();
              setLog([]);
            }}
          >
            <DeleteIcon size={15} />
          </ControlButton>
        </div>
        {log.length === 0 && <p className="small muted">Aucune erreur enregistrée sur cet appareil.</p>}
        <ul className="stack" style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {log.map((entry) => (
            <li key={entry.at + entry.where}>
              <small className="muted">{new Date(entry.at).toLocaleString("fr-FR")} · {entry.where}</small>
              <pre className="small" style={{ whiteSpace: "pre-wrap" }}>{entry.detail}</pre>
            </li>
          ))}
        </ul>
      </section>

      <section className="panel stack">
        <h2>Analyses enregistrées</h2>
        <p className="small muted">
          Les analyses complètes sont enregistrées sur cet appareil. Régénérer une analyse la remplace et utilise des crédits IA.
        </p>
      </section>
    </div>
  );
}
