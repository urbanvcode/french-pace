// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { usePathname, useRouter } from "next/navigation";
import ControlButton from "@/components/ui/ControlButton";
import { HelpIcon, iconSize } from "@/components/ui/icons";
import { guideForPath } from "@/lib/help-guides";

/**
 * The « ? » of the top bar, small and faded until pointed at: opens this screen's guide in Aide. Screens without their own guide
 * (Aide itself, design samples) show nothing.
 */
export default function ScreenHelp({ className = "" }: { className?: string }) {
  const path = usePathname() ?? "/";
  const router = useRouter();
  const guide = guideForPath(path);
  if (!guide) return null;
  const label = `Aide : ${guide.name.fr}`;
  return (
    <ControlButton
      variant="icon"
      size="inline"
      className={className}
      tooltip={label}
      aria-label={label}
      onClick={() => router.push(`/aide/${guide.slug}`)}
      data-screen-help={guide.slug}
    >
      <HelpIcon size={iconSize.sm} aria-hidden="true" />
    </ControlButton>
  );
}
