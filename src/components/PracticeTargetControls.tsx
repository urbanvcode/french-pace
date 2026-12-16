// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import VisualOptions from "@/components/ui/VisualOptions";
import PracticeFormatIcon from "@/components/PracticeFormatIcon";
import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import TextField from "@/components/ui/TextField";
import t from "@/components/ui/Type.module.css";
import { MilestoneIcon } from "@/components/ui/icons";
import { practiceFormats, practiceFormatLabels } from "@/lib/interactive-practice";
import s from "./PracticeTargetControls.module.css";

/**
 * « Pratique ciblée » in Révision (12.15): the answer types, as the shared choices, and the point to
 * work on, as the shared TextField, in one glass panel.
 */
export default function PracticeTargetControls({
  format,
  focus,
  onFormat,
  onFocus,
}: {
  format: string;
  focus: string;
  onFormat: (value: string) => void;
  onFocus: (value: string) => void;
}) {
  return formatQuotedNodes(
    <Surface material="panel" padding="none" className={s.panel}>
      <SectionHeading icon={MilestoneIcon} tone="flag-1" as="h3">
        Pratique ciblée
      </SectionHeading>
      <div className={s.group}>
        <span className={t.label}>Type de réponse</span>
        <VisualOptions
          multiple
          allowSearch={false}
          label="Type de réponse"
          value={format}
          onChange={onFormat}
          options={practiceFormats.map((id) => ({
            value: id,
            label: practiceFormatLabels[id],
            icon: <PracticeFormatIcon format={id} />,
          }))}
        />
      </div>
      <TextField
        label="Point précis à travailler"
        value={focus}
        onChange={(event) => onFocus(event.target.value)}
        maxLength={600}
        placeholder="Ex. ne… jamais / ne… plus, logement, réponses au passé"
      />
      {/* Outside the field: TextField's hint sits in its label, and this one is too long for a name. */}
      <p className={t.meta}>
        Choisissez un ou plusieurs formats. « Formats variés » utilise tous les types. Le point ciblé s’applique à vos
        mots ou notions sélectionnés.
      </p>
    </Surface>,
  );
}
