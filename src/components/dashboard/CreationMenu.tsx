// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import ControlButton from "@/components/ui/ControlButton";
import SurfaceButton from "@/components/ui/SurfaceButton";
import {
  AddIcon,
  GoIcon,
  LessonIcon,
  RevisionIcon,
  iconSize,
} from "@/components/ui/icons";
import s from "./CreationMenu.module.css";

const OnDemandActivity = dynamic(
  () => import("@/components/flashcards/OnDemandActivity"),
  { ssr: false },
);

export default function CreationMenu() {
  const [open, setOpen] = useState(false);
  const [activity, setActivity] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  const leave = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => {
    const outside = (event: PointerEvent) => {
      if (!root.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape" && open) {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener("pointerdown", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("keydown", escape);
      if (leave.current) clearTimeout(leave.current);
    };
  }, [open]);
  return (
    <>
      <div
        ref={root}
        className={s.root}
        onPointerEnter={(event) => {
          if (leave.current) clearTimeout(leave.current);
          if (event.pointerType === "mouse") setOpen(true);
        }}
        onPointerLeave={() => {
          leave.current = setTimeout(() => setOpen(false), 180);
        }}
        onBlur={(event) => {
          if (!event.currentTarget.contains(event.relatedTarget))
            setOpen(false);
        }}
      >
        <ControlButton
          ref={trigger}
          variant="primary"
          size="comfortable"
          icon={<AddIcon size={iconSize.lg} />}
          aria-label="Créer une activité ou une leçon"
          aria-expanded={open}
          aria-controls={open ? "dashboard-creation-options" : undefined}
          onClick={() => setOpen(true)}
        >
          Créer
        </ControlButton>
        {open && (
          <div
            id="dashboard-creation-options"
            className={`material-popover motion-enter ${s.options}`}
            aria-label="Que souhaitez-vous créer ?"
          >
            <small className={s.kicker}>À VOUS DE CHOISIR</small>
            <SurfaceButton
              className={s.option}
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
                setActivity(true);
              }}
            >
              <span className={`${s.mark} ${s.flagA}`} aria-hidden="true">
                <RevisionIcon size={iconSize.lg} />
              </span>
              <span>
                <b>Une activité</b>
                <small>Une pratique ciblée pour aujourd’hui.</small>
              </span>
              <GoIcon size={iconSize.md} className={s.go} />
            </SurfaceButton>
            <SurfaceButton
              className={s.option}
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
                window.dispatchEvent(
                  new CustomEvent("frenchprep:create-lesson", {
                    // From home no competence is chosen yet: the creator asks it first (12.1).
                    detail: { skill: "listening", chooseSkill: true },
                  }),
                );
              }}
            >
              <span className={`${s.mark} ${s.flagB}`} aria-hidden="true">
                <LessonIcon size={iconSize.lg} />
              </span>
              <span>
                <b>Une leçon</b>
                <small>Un support et une séance sur mesure.</small>
              </span>
              <GoIcon size={iconSize.md} className={s.go} />
            </SurfaceButton>
          </div>
        )}
      </div>
      {activity && (
        <OnDemandActivity
          buttonClass=""
          initialOpen
          hideTrigger
          onDismiss={() => {
            setActivity(false);
            requestAnimationFrame(() => trigger.current?.focus());
          }}
        />
      )}
    </>
  );
}
