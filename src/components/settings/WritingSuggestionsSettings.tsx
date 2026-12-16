// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useWritingSuggestionsPreference } from "@/lib/writing/suggestion-preferences";
import { useSettingsLanguage } from "./useSettingsLanguage";
import {
  suggestionTypes,
  suggestionTypeLabels,
} from "@/lib/writing/suggestion-types";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ControlButton from "@/components/ui/ControlButton";
import SettingsPanel, { SettingNote, SettingRow, SettingRows } from "@/components/ui/SettingsPanel";
import Toggle from "@/components/ui/Toggle";
import {
  RestartIcon,
  WritingAidIcon,
  iconSize,
} from "@/components/ui/icons";

/** Réglages, Apprentissage: the help offered while writing, and its two resets. */
export default function WritingSuggestionsSettings() {
  const en = useSettingsLanguage() === "en";
  const preferences = useWritingSuggestionsPreference();
  const { confirm, confirmDialog } = useConfirmDialog();
  return (
    <SettingsPanel
      icon={<WritingAidIcon size={iconSize.md} />}
      title={en ? "Writing assistance" : "Aide à l’écriture"}
      meta={
        en
          ? "Saved on this device · Inserted only when you choose · Off in exams."
          : "Enregistré sur cet appareil · Insertion à votre choix · Aucune suggestion dans les examens."
      }
    >
      <Toggle
        layout="row"
        label={en ? "Word & phrase suggestions" : "Suggestions de mots et d’expressions"}
        hint={
          en
            ? "Local suggestions on by default in writing editors."
            : "Activer les suggestions locales par défaut dans les éditeurs."
        }
        checked={preferences.globalEnabled}
        disabled={!preferences.ready}
        onChange={(event) => preferences.setGlobal(event.target.checked)}
      />
      <SettingRows label={en ? "Suggestion types by default" : "Types de suggestions par défaut"}>
      {suggestionTypes.map((type) => (
        <Toggle
          key={type}
          layout="row"
          label={suggestionTypeLabels[type][en ? "en" : "fr"]}
          hint={suggestionTypeLabels[type][en ? "englishDescription" : "description"]}
          checked={preferences.globalTypes[type]}
          disabled={!preferences.ready}
          onChange={(event) => preferences.setType(type, event.target.checked)}
        />
      ))}
      </SettingRows>
      {!Object.values(preferences.globalTypes).some(Boolean) && (
        <SettingNote role="status">
          {en
            ? "All types are off. Turn one on to receive suggestions."
            : "Tous les types sont désactivés. Activez-en au moins un pour recevoir des suggestions."}
        </SettingNote>
      )}
      <SettingRow
        label={en ? "Restore defaults in editors" : "Rétablir les choix généraux"}
        meta={
          en
            ? "Replace each editor’s own choices with these settings."
            : "Remplacer les choix individuels des éditeurs par ces réglages."
        }
        control={
          <ControlButton
            size="row"
            variant="secondary"
            icon={<RestartIcon size={iconSize.md} />}
            disabled={!preferences.ready}
            aria-label={en ? "Apply default to every editor" : "Appliquer le choix général à tous les éditeurs"}
            onClick={preferences.resetOverrides}
          >
            {en ? "Restore" : "Rétablir"}
          </ControlButton>
        }
      />
      <SettingRow
        label={en ? "Reset learned suggestions" : "Réinitialiser les préférences apprises"}
        meta={
          en
            ? "Forget accepted and dismissed suggestions. Your saved vocabulary stays."
            : "Oublier les suggestions choisies ou écartées. Votre vocabulaire est conservé."
        }
        control={
          <ControlButton
            size="row"
            variant="danger"
            icon={<RestartIcon size={iconSize.md} />}
            disabled={!preferences.ready}
            aria-label={en ? "Reset learned suggestions" : "Réinitialiser les suggestions apprises"}
            onClick={async () => {
              const yes = await confirm({
                title: en ? "Forget learned suggestions?" : "Oublier les suggestions apprises ?",
                message: en
                  ? "Accepted and dismissed suggestions are forgotten. Your saved vocabulary stays."
                  : "Les suggestions choisies ou écartées sont oubliées. Votre vocabulaire est conservé.",
                confirmLabel: en ? "Forget" : "Oublier",
                destructive: true,
      cancelLabel: en ? "Cancel" : "Annuler",
      choiceLabel: en ? "Confirm your choice" : "Confirmer votre choix",
              });
              if (yes) preferences.resetLearning();
            }}
          >
            {en ? "Reset" : "Réinitialiser"}
          </ControlButton>
        }
      />
      {confirmDialog}
    </SettingsPanel>
  );
}
