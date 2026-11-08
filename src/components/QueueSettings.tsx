"use client";

import { useEffect, useState } from "react";
import { ControlLink } from "@/components/ui/ControlButton";
import {
  RecurringIcon,
  SettingsIcon,
  iconSize,
} from "@/components/ui/icons";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import { changeQueue } from "@/lib/job-queue-client";
import {
  QUEUE_CHOICES,
  readQueueChoices,
  type QueueChoices,
  type QueueCleanup,
  type QueueShow,
} from "@/lib/job-queue-settings";
import type { JobSnapshot } from "@/lib/job-list";
import SettingsPanel, { SettingNote, SettingRow, SettingRows } from "@/components/ui/SettingsPanel";
import MarkLookSetting from "@/components/settings/MarkLookSetting";
import s from "./QueueSettings.module.css";

/** The queue's settings, in its panel and in Réglages, saved on the server so both agree. */
export default function QueueSettings({
  choices,
  onSnapshot,
  linkToSettings = false,
}: {
  choices: QueueChoices;
  onSnapshot: (next: JobSnapshot) => void;
  /** In the panel: the way on to the rest of the app's settings. */
  linkToSettings?: boolean;
}) {
  const [error, setError] = useState("");
  const change = (update: Partial<QueueChoices>) => {
    setError("");
    changeQueue({ action: "settings", choices: update })
      .then(onSnapshot)
      .catch((cause: Error) => setError(cause.message));
  };
  return (
    <SettingRows data-queue-settings>
      <SettingRow
        label="Afficher la file"
        meta="Masquée, elle revient si un travail échoue."
        info="Vous la rallumez ici, dans Réglages, Apparence."
        control={
          <Tabs
            label="Afficher la file"
            value={choices.show}
            onChange={(show: QueueShow) => change({ show })}
            items={[
              { id: "always", label: "Toujours" },
              { id: "job", label: "Pendant un travail" },
              { id: "hidden", label: "Masquée" },
            ]}
          />
        }
      />
      <SettingRow
        label="Effacer les travaux terminés"
        meta="Seule la ligne s’efface, vos résultats restent."
        info="Un échec reste jusqu’à ce que vous le retiriez."
        control={
          <Tabs
            label="Effacer les travaux terminés"
            value={choices.cleanup}
            onChange={(cleanup: QueueCleanup) => change({ cleanup })}
            items={[
              { id: "1h", label: "Après 1 h" },
              { id: "1d", label: "1 jour" },
              { id: "7d", label: "7 jours" },
              { id: "never", label: "Jamais" },
            ]}
          />
        }
      />
      <MarkLookSetting />
      <Toggle
        layout="row"
        label="Refermer quand tout est terminé"
        checked={choices.autoClose}
        onChange={(event) => change({ autoClose: event.currentTarget.checked })}
      />
      <Toggle
        layout="row"
        label="Petite notification quand c’est prêt"
        checked={choices.notice}
        onChange={(event) => change({ notice: event.currentTarget.checked })}
      />
      <Toggle
        layout="row"
        label="L’indiquer dans le titre de l’onglet"
        hint="« ✓ Prêt », utile quand vous êtes sur un autre onglet."
        checked={choices.tabTitle}
        onChange={(event) => change({ tabTitle: event.currentTarget.checked })}
      />
      {error && <SettingNote role="alert">{error}</SettingNote>}
      {linkToSettings && (
        <div className={s.foot}>
          <ControlLink
            href="/settings"
            size="row"
            icon={<SettingsIcon size={iconSize.sm} />}
          >
            Tous les réglages
          </ControlLink>
        </div>
      )}
    </SettingRows>
  );
}

/** The same settings as a section of Réglages, which works when the list itself is hidden. */
export function QueueSettingsSection() {
  const [choices, setChoices] = useState<QueueChoices>(QUEUE_CHOICES);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    let live = true;
    fetch("/api/ai/queue", { cache: "no-store" })
      .then((response) => (response.ok ? response.json() : null))
      .then((body: JobSnapshot | null) => {
        if (!live || !body) return;
        setChoices(readQueueChoices(body.settings));
        setReady(true);
      })
      .catch(() => {
        /* the section stays on its defaults until the next visit */
      });
    return () => {
      live = false;
    };
  }, []);
  return (
    <SettingsPanel
      icon={<RecurringIcon size={iconSize.md} />}
      title="File des générations"
      meta="Ce que l’IA prépare, et sa file en bas de l’écran."
      data-queue-settings-section={ready || undefined}
    >
      <QueueSettings
        choices={choices}
        onSnapshot={(next) => setChoices(readQueueChoices(next.settings))}
      />
    </SettingsPanel>
  );
}
