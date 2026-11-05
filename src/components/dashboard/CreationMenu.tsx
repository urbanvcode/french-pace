"use client";
import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { ArrowUpRight, BookOpen, Layers } from "lucide-react";
import ControlButton from "@/components/ui/ControlButton";
import { AddIcon } from "@/components/ui/icons";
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
          icon={<AddIcon size={17} />}
          aria-label="Créer une activité ou une leçon"
          aria-expanded={open}
          aria-controls="dashboard-creation-options"
          onClick={() => setOpen(true)}
        >
          Créer
        </ControlButton>
        {open && (
          <div
            id="dashboard-creation-options"
            className={`material-frost motion-enter ${s.options}`}
            aria-label="Que souhaitez-vous créer ?"
          >
            <small>À VOUS DE CHOISIR</small>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
                setActivity(true);
              }}
            >
              <Layers size={21} />
              <span>
                <b>Une activité</b>
                <small>Une pratique ciblée pour aujourd’hui.</small>
              </span>
              <ArrowUpRight size={16} />
            </button>
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                trigger.current?.focus();
                window.dispatchEvent(
                  new CustomEvent("frenchprep:create-lesson", {
                    detail: { skill: "listening" },
                  }),
                );
              }}
            >
              <BookOpen size={21} />
              <span>
                <b>Une leçon</b>
                <small>Un support et une séance sur mesure.</small>
              </span>
              <ArrowUpRight size={16} />
            </button>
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
