// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import Badge from "@/components/ui/Badge";
import { DemoIcon, iconSize } from "@/components/ui/icons";
import { isStarterItem } from "@/lib/starter-pack";

/** « Démo » on a lesson, grammar lesson or Daily French scene that came with the starter pack. */
export default function DemoBadge({ kind, id }: { kind: Parameters<typeof isStarterItem>[0]; id: string }) {
  if (!isStarterItem(kind, id)) return null;
  return (
    <Badge icon={<DemoIcon size={iconSize.sm} aria-hidden="true" />} title="Contenu du pack de démo, prêt sans IA" data-demo-tag>
      Démo
    </Badge>
  );
}
