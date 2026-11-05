"use client";
import { Sparkles } from "lucide-react";
import LottieMark from "@/components/ui/LottieMark";
import s from "./WordQueuePanel.module.css";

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
        fallback={<Sparkles size={22} />}
      />
    </span>
  );
}
