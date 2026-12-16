// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { ControlLink } from "@/components/ui/ControlButton";
import { IdeaIcon, iconSize } from "@/components/ui/icons";
import { ideaUrl } from "@/lib/feature-request";
import appPackage from "../../../package.json";

/** Opens GitHub's idea form in a new tab, with the version filled in. Beside « Report a problem ». */
export function SuggestIdeaButton({
  variant = "quiet",
  label = "Suggest an idea",
}: {
  variant?: "primary" | "secondary" | "quiet";
  label?: string;
}) {
  return (
    <ControlLink
      href={ideaUrl(appPackage.version)}
      target="_blank"
      rel="noreferrer"
      variant={variant}
      icon={<IdeaIcon size={iconSize.md} />}
      data-suggest-idea
    >
      {label}
    </ControlLink>
  );
}
