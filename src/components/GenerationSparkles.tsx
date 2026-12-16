// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { AiIcon, iconSize } from "@/components/ui/icons";
import LottieMark from "@/components/ui/LottieMark";
import s from "./GenerationSparkles.module.css";

export default function GenerationSparkles({
  variant = "task",
  active = true,
}: {
  variant?: "queue" | "task";
  active?: boolean;
}) {
  return (
    <span className={s.sparkles} data-variant={variant} aria-hidden="true">
      <LottieMark
        name={variant === "queue" ? "queue" : "generating"}
        active={active}
        className={s.animation}
        fallback={<AiIcon size={iconSize.lg} />}
      />
    </span>
  );
}
