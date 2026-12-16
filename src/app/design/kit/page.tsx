// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import Badge from "@/components/ui/Badge";
import Chip, { ChipRow } from "@/components/ui/Chip";
import ControlButton, { ControlGroup, ControlLink } from "@/components/ui/ControlButton";
import {
  AddIcon,
  AiIcon,
  CancelIcon,
  ContinueIcon,
  CopyIcon,
  CorrectIcon,
  DeleteIcon,
  HistoryIcon,
  LaterIcon,
  OptionsIcon,
  RefreshIcon,
  SaveIcon,
  WarningIcon,
  WrongIcon,
} from "@/components/ui/icons";
import SkillMark from "@/components/ui/SkillMark";
import { skillIcons } from "@/components/ui/skill-icons";
import Slider from "@/components/ui/Slider";
import Surface, { Card } from "@/components/ui/Surface";
import Tabs from "@/components/ui/Tabs";
import Toggle from "@/components/ui/Toggle";
import { skills, type SkillId } from "@/lib/skill-appearance";
import s from "../_samples/samples.module.css";

const ids = Object.keys(skills) as SkillId[];

/** The shared components, in every state a screenshot can show. */
export default function ComponentKit() {
  const [on, setOn] = useState(true);
  const [off, setOff] = useState(false);
  const [filter, setFilter] = useState<SkillId | "all">("all");
  const [tab, setTab] = useState("apercu");
  const [line, setLine] = useState("apercu");
  const [volume, setVolume] = useState(0.4);
  return (
    <div className={`${s.narrow} motion-enter`}>
      <h1 className={s.pageTitle}>Composants</h1>

      <section className={s.kitGroup} aria-label="Boutons">
        <h2 className={s.sectionTitle}>Boutons</h2>
        <div className={s.kitRow}>
          <ControlButton
            variant="primary"
            size="comfortable"
            icon={<AddIcon size={16} />}
          >
            Principal
          </ControlButton>
          <ControlButton size="comfortable" icon={<SaveIcon size={16} />}>
            Secondaire
          </ControlButton>
          <ControlButton
            variant="quiet"
            size="comfortable"
            icon={<LaterIcon size={16} />}
          >
            Discret
          </ControlButton>
          <ControlButton
            variant="danger"
            size="comfortable"
            icon={<DeleteIcon size={16} />}
          >
            Supprimer
          </ControlButton>
          <ControlButton size="comfortable" icon={<AiIcon size={16} />}>
            Action IA
          </ControlButton>
          <ControlButton size="comfortable" icon={<CancelIcon size={16} />}>
            Annuler
          </ControlButton>
          <ControlButton
            variant="primary"
            size="comfortable"
            icon={<ContinueIcon size={16} />}
            disabled
          >
            Indisponible
          </ControlButton>
        </div>
        <div className={s.kitRow}>
          <ControlButton variant="icon" size="row" tooltip="Copier">
            <CopyIcon size={16} />
          </ControlButton>
          <ControlGroup aria-label="Outils">
            <ControlButton variant="icon" tooltip="Actualiser">
              <RefreshIcon size={16} />
            </ControlButton>
            <ControlButton variant="icon" tooltip="Historique" aria-pressed>
              <HistoryIcon size={16} />
            </ControlButton>
            <ControlButton variant="icon" tooltip="Options">
              <OptionsIcon size={16} />
            </ControlButton>
          </ControlGroup>
        </div>
      </section>

      <section className={s.kitGroup} aria-label="Filtres">
        <h2 className={s.sectionTitle}>Filtres</h2>
        <ChipRow label="Compétence">
          <Chip selected={filter === "all"} onClick={() => setFilter("all")} count={24}>
            Tout
          </Chip>
          {ids.map((id) => {
            const Icon = skillIcons[id];
            return (
              <Chip
                key={id}
                selected={filter === id}
                onClick={() => setFilter(id)}
                icon={<Icon />}
              >
                {skills[id].shortLabel}
              </Chip>
            );
          })}
          <Chip disabled>Indisponible</Chip>
        </ChipRow>
      </section>

      <section className={s.kitGroup} aria-label="Onglets">
        <h2 className={s.sectionTitle}>Onglets</h2>
        <div className={s.kitRow}>
          <Tabs
            label="Exemple segmenté"
            value={tab}
            onChange={setTab}
            items={[
              { id: "apercu", label: "Aperçu" },
              { id: "details", label: "Détails" },
              { id: "historique", label: "Historique" },
            ]}
          />
        </div>
        <Tabs
          label="Exemple souligné"
          variant="underline"
          value={line}
          onChange={setLine}
          items={[
            { id: "apercu", label: "Aperçu" },
            { id: "details", label: "Détails" },
            { id: "historique", label: "Historique" },
          ]}
        />
      </section>

      <section className={s.kitGroup} aria-label="Interrupteurs et curseur">
        <h2 className={s.sectionTitle}>Interrupteurs et curseur</h2>
        <div className={s.kitRow}>
          <Toggle
            label="Traductions"
            hint="Afficher au survol"
            checked={on}
            onChange={(event) => setOn(event.currentTarget.checked)}
          />
          <Toggle
            label="Lecture automatique"
            checked={off}
            onChange={(event) => setOff(event.currentTarget.checked)}
          />
          <Toggle label="Indisponible" disabled />
        </div>
        <Slider
          className={s.kitSlider}
          label="Volume"
          value={volume}
          onChange={setVolume}
          valueLabel={`${Math.round(volume * 100)} %`}
        />
      </section>

      <section className={s.kitGroup} aria-label="Voile et verre">
        <h2 className={s.sectionTitle}>Voile et verre</h2>
        <p>
          PageWash derrière la page et Surface material=&quot;panel&quot; pour ses panneaux : le
          standard de la page d’accueil, avec une identité par écran ou par compétence.
        </p>
        <ControlLink href="/design/wash" size="comfortable" icon={<ContinueIcon size={16} />}>
          Voir le voile et le verre
        </ControlLink>
      </section>

      <section className={s.kitGroup} aria-label="Surfaces et cartes">
        <h2 className={s.sectionTitle}>Surfaces et cartes</h2>
        <div className={s.kitGrid}>
          <Card
            mark={<SkillMark skill="listening" />}
            title="Le journal de 8 heures"
            note="Compréhension orale · 12 min"
            actions={
              <ControlButton variant="icon" tooltip="Options">
                <OptionsIcon size={16} />
              </ControlButton>
            }
          >
            <span className={s.quiet}>Une carte avec sa marque et ses actions.</span>
          </Card>
          <Surface interactive>
            <b>Carte cliquable</b>
            <br />
            <span className={s.quiet}>Réagit au survol.</span>
          </Surface>
          <Surface material="sunken">
            <b>Zone en retrait</b>
            <br />
            <span className={s.quiet}>Pour une explication ou un groupe.</span>
          </Surface>
        </div>
        <div className={s.kitRow}>
          <Badge tone="correct" icon={<CorrectIcon />}>
            Juste
          </Badge>
          <Badge tone="partial">En partie</Badge>
          <Badge tone="incorrect" icon={<WrongIcon />}>
            Faux
          </Badge>
          <Badge tone="warn" icon={<WarningIcon />}>
            Attention
          </Badge>
          <Badge icon={<AiIcon />}>IA</Badge>
        </div>
      </section>
    </div>
  );
}
