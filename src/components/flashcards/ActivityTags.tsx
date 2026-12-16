// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import Badge from "@/components/ui/Badge";
import { AddIcon, DemoIcon, PremiumVoiceIcon, iconSize } from "@/components/ui/icons";
import type { Activity } from "@/lib/schedule/planner";

/**
 * The tags on an activity's card and row: « Démo » for the starter pack (instead of « À la
 * demande »), « Voix premium » when its audio was made with ElevenLabs, « À la demande » otherwise
 * for an activity made outside the plan.
 */
export function hasActivityTags(task: { custom?: boolean; activity: Activity }) {
  return !!(task.custom || task.activity.demo || task.activity.premiumVoice);
}

export default function ActivityTags({ task }: { task: { custom?: boolean; activity: Activity } }) {
  return (
    <>
      {task.activity.demo ? (
        <Badge icon={<DemoIcon size={iconSize.sm} aria-hidden="true" />} title="Activité du pack de démo, prête sans IA" data-demo-tag>
          Démo
        </Badge>
      ) : task.custom ? (
        <Badge icon={<AddIcon size={iconSize.sm} aria-hidden="true" />}>À la demande</Badge>
      ) : null}
      {task.activity.premiumVoice && (
        <Badge icon={<PremiumVoiceIcon size={iconSize.sm} aria-hidden="true" />} title="Audio enregistré avec une voix premium (ElevenLabs)" data-premium-voice-tag>
          Voix premium
        </Badge>
      )}
    </>
  );
}
