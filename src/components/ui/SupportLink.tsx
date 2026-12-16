// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { ControlLink } from "@/components/ui/ControlButton";
import { SupportIcon, iconSize } from "@/components/ui/icons";
import { SUPPORT_URL } from "@/lib/support";


/** « Buy me a coffee », beside « Report a problem » and « Suggest an idea ». */
export function SupportButton({
  variant = "quiet",
  label = "Buy me a coffee",
  size,
}: {
  variant?: "primary" | "secondary" | "quiet";
  label?: string;
  size?: "row";
}) {
  return (
    <ControlLink
      href={SUPPORT_URL}
      target="_blank"
      rel="noreferrer"
      variant={variant}
      size={size}
      icon={<SupportIcon size={iconSize.md} />}
      data-support-link
    >
      {label}
    </ControlLink>
  );
}
