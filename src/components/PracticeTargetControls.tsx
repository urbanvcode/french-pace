"use client";

import { formatQuotedNodes } from "@/components/ui/QuotedText";
import VisualOptions from "@/components/ui/VisualOptions";
import PracticeFormatIcon from "@/components/PracticeFormatIcon";
import { Target, Layers } from "lucide-react";
import {
  practiceFormats,
  practiceFormatLabels,
} from "@/lib/interactive-practice";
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
  return formatQuotedNodes((
    <div className="panel stack" style={{ padding: 18 }}>
      <div className="row gap-sm">
        <Target size={18} />
        <strong>Pratique ciblée</strong>
      </div>
      <div className="field">
        <span>
          <Layers size={14} /> Type de réponse
        </span>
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
      <label className="field">
        Point précis à travailler
        <input
          value={focus}
          onChange={(e) => onFocus(e.target.value)}
          maxLength={600}
          placeholder="Ex. ne… jamais / ne… plus, logement, réponses au passé"
        />
      </label>
      <p className="small muted">
        Choisissez un ou plusieurs formats. « Formats variés » utilise tous les
        types. Le point ciblé s’applique à vos mots ou notions sélectionnés.
      </p>
    </div>
  ));
}
