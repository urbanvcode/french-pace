"use client";

import { useEffect, useState } from "react";
import { ControlLink } from "@/components/ui/ControlButton";
import { iconSize, SettingsIcon } from "@/components/ui/icons";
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
    <div className={s.settings} data-queue-settings>
      <div className={s.setting}>
        <span className={s.label}>Afficher la file</span>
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
        <span className={s.hint}>
          Masquée, elle revient seulement si un travail échoue. Vous la rallumez
          dans Réglages, sous Apparence.
        </span>
      </div>
      <div className={s.setting}>
        <span className={s.label}>Effacer les travaux terminés</span>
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
        <span className={s.hint}>
          Seule la ligne s’efface : vos résultats restent dans l’app. Un échec
          reste jusqu’à ce que vous le retiriez.
        </span>
      </div>
      <MarkLookSetting />
      <Toggle
        label="Refermer quand tout est terminé"
        checked={choices.autoClose}
        onChange={(event) => change({ autoClose: event.currentTarget.checked })}
      />
      <Toggle
        label="Petite notification quand c’est prêt"
        checked={choices.notice}
        onChange={(event) => change({ notice: event.currentTarget.checked })}
      />
      <Toggle
        label="L’indiquer dans le titre de l’onglet"
        hint="« ✓ Prêt », utile quand vous êtes sur un autre onglet."
        checked={choices.tabTitle}
        onChange={(event) => change({ tabTitle: event.currentTarget.checked })}
      />
      {error && (
        <p role="alert" className={s.error}>
          {error}
        </p>
      )}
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
    </div>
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
    <section
      className={`panel settings-option-section ${s.section}`}
      data-queue-settings-section={ready || undefined}
    >
      <h3>File des générations</h3>
      <QueueSettings
        choices={choices}
        onSnapshot={(next) => setChoices(readQueueChoices(next.settings))}
      />
    </section>
  );
}
