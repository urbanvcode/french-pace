// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import {
  DeleteIcon,
  DiagnosticIcon,
  HistoryIcon,
  RefreshIcon,
  WarningIcon,
  iconSize,
} from "@/components/ui/icons";
import SettingsPanel, { SettingNote, SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import s from "./SettingsPage.module.css";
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
            title: job.label || "IA",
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
  const deviceLabel = en ? "Inference processor" : "Processeur d’inférence";
  return (
    <div className={s.contents} data-testid="diagnostic-settings">
      <SettingsPanel
      icon={<DiagnosticIcon size={iconSize.md} />}
        title={en ? "Speech recognition" : "Reconnaissance vocale"}
        meta={en ? "Details for understanding a problem. Learning screens don’t need them." : "Ces détails servent à comprendre un problème. Les écrans d’apprentissage n’en ont pas besoin."}
      >
        <SpeechHardwareStatus en={en} />
        <SettingRow
          label={deviceLabel}
          meta={
            en
              ? `GPU uses CUDA for local models. Active model: ${model?.name ?? asr.model}, changed in Audio & speech.`
              : `GPU utilise CUDA pour les modèles locaux. Modèle actif : ${model?.name ?? asr.model}, à changer dans Audio et voix.`
          }
          control={
            <Tabs
              label={deviceLabel}
              value={asr.device}
              onChange={(device: "gpu" | "auto" | "cpu") => setAsr(saveAsrSettings({ device }))}
              items={[
                { id: "gpu", label: "GPU · CUDA" },
                { id: "auto", label: en ? "Automatic" : "Automatique" },
                { id: "cpu", label: "CPU" },
              ]}
            />
          }
        />
      </SettingsPanel>
      <SettingsPanel
      icon={<HistoryIcon size={iconSize.md} />}
        title={en ? "Recent AI jobs" : "Tâches IA récentes"}
        meta={en ? "The last twenty, with their connection and error." : "Les vingt dernières, avec leur connexion et leur erreur."}
        actions={
          <ControlButton variant="icon" tooltip={en ? "Refresh" : "Actualiser"} onClick={() => void refresh()}>
            <RefreshIcon size={iconSize.md} />
          </ControlButton>
        }
      >
        {loaded && tasks.length === 0 && <SettingNote>{en ? "No recent jobs." : "Aucune tâche récente."}</SettingNote>}
        {tasks.map((task) => (
          <SettingRow
            key={task.id}
            label={task.title}
            meta={[en ? task.status : STATUS_FR[task.status] ?? task.status, task.detail].filter(Boolean).join(" · ")}
          >
            {task.error && <pre className={s.code}>{task.error}</pre>}
          </SettingRow>
        ))}
      </SettingsPanel>
      <SettingsPanel
      icon={<WarningIcon size={iconSize.md} />}
        title={en ? "Request errors" : "Erreurs de requêtes"}
        meta={
          en
            ? "Saved on this device, with the full analyses: regenerating one replaces it and uses AI credits."
            : "Enregistrées sur cet appareil. Les analyses complètes y sont aussi : en régénérer une la remplace et utilise des crédits IA."
        }
        actions={
          <ControlButton
            variant="icon"
            danger
            tooltip={en ? "Clear the list" : "Effacer la liste"}
            onClick={() => {
              clearDiagnosticLog();
              setLog([]);
            }}
          >
            <DeleteIcon size={iconSize.md} />
          </ControlButton>
        }
      >
        {log.length === 0 && <SettingNote>{en ? "No error saved on this device." : "Aucune erreur enregistrée sur cet appareil."}</SettingNote>}
        {log.map((entry) => (
          <SettingRow
            key={entry.at + entry.where}
            label={entry.where}
            meta={new Date(entry.at).toLocaleString(en ? "en-GB" : "fr-FR")}
          >
            <pre className={s.code}>{entry.detail}</pre>
          </SettingRow>
        ))}
      </SettingsPanel>
    </div>
  );
}
