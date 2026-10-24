"use client";
import { useId, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowDown, ArrowUp, Check, GripVertical, Layers } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import {
  readTaskResponse,
  type PublicListeningTask,
} from "@/lib/listening-tasks";
import s from "./ListeningTaskAnswer.module.css";

export default function ListeningTaskAnswer({
  task,
  value,
  onChange,
  disabled,
}: {
  task: PublicListeningTask;
  value: string;
  onChange: (value: string) => void;
  disabled: boolean;
}) {
  const saved = readTaskResponse(task, value);
  const order = saved?.order || task.items.map((item) => item.id);
  const list = useRef<HTMLOListElement>(null);
  const dragged = useRef<string | null>(null);
  const [dragging, setDragging] = useState<string | null>(null);
  const [target, setTarget] = useState<number | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const instructions = useId();
  const offset = useRef({ x: 0, y: 0 });
  const [floating, setFloating] = useState<{
    id: string;
    left: number;
    top: number;
    width: number;
  } | null>(null);
  function floatCard(id: string, x: number, y: number, element: HTMLElement) {
    const box = element.closest("[data-card-id]")!.getBoundingClientRect();
    offset.current = { x: x - box.left, y: y - box.top };
    setFloating({ id, left: box.left, top: box.top, width: box.width });
  }
  function follow(x: number, y: number) {
    setFloating((current) =>
      current
        ? { ...current, left: x - offset.current.x, top: y - offset.current.y }
        : null,
    );
  }
  function begin(id: string, index: number) {
    dragged.current = id;
    setDragging(id);
    setTarget(index);
  }
  function cancel() {
    dragged.current = null;
    setDragging(null);
    setTarget(null);
    setFloating(null);
  }
  function drop(index: number) {
    const from = order.indexOf(dragged.current || "");
    if (!disabled && from >= 0 && index !== from) {
      const next = [...order];
      next.splice(index, 0, next.splice(from, 1)[0]);
      onChange(JSON.stringify({ order: next }));
      setAnnouncement(`Étape déplacée en position ${index + 1}.`);
    }
    cancel();
  }
  function position(y: number) {
    const slots = Array.from(list.current?.children || []);
    return slots.reduce((best, slot, index) => {
      const box = slot.getBoundingClientRect(),
        previous = slots[best].getBoundingClientRect();
      return Math.abs(y - box.top - box.height / 2) <
        Math.abs(y - previous.top - previous.height / 2)
        ? index
        : best;
    }, 0);
  }
  function move(index: number, direction: number) {
    const next = [...order];
    [next[index], next[index + direction]] = [
      next[index + direction],
      next[index],
    ];
    onChange(JSON.stringify({ order: next }));
  }
  return (
    <div
      className={s.task}
      role="group"
      aria-label={
        task.kind === "chronology"
          ? "Remettre les décisions dans l’ordre"
          : "Classer les informations"
      }
    >
      {task.kind === "chronology" ? (
        <>
          {floating &&
            createPortal(
              <div
                data-drag-preview="true"
                aria-hidden="true"
                className={s.dragGhost}
                style={{
                  left: floating.left,
                  top: floating.top,
                  width: floating.width,
                }}
              >
                <GripVertical size={18} />
                <span>
                  {task.items.find((item) => item.id === floating.id)?.text}
                </span>
              </div>,
              document.body,
            )}
          <span id={instructions} className={s.srOnly}>
            Glissez les cartes dans les emplacements numérotés. Au clavier :
            espace pour saisir, flèches pour choisir la position, entrée pour
            déposer, échap pour annuler.
          </span>
          <span role="status" className={s.srOnly}>
            {announcement}
          </span>
          <ol ref={list} className={s.order}>
            {order.map((id, index) => (
              <li key={index} data-slot={index + 1}>
                <span className={s.number} aria-label={`Position ${index + 1}`}>
                  {index + 1}
                </span>
                <div
                  data-card-id={id}
                  className={`${s.card} ${dragging === id ? s.dragging : ""} ${dragging && target === index ? s.dropTarget : ""}`}
                  data-draggable={!disabled}
                  onPointerDown={(event) => {
                    if (
                      disabled ||
                      event.button !== 0 ||
                      (event.target as HTMLElement).closest("button")
                    )
                      return;
                    event.preventDefault();
                    event.currentTarget.setPointerCapture(event.pointerId);
                    begin(id, index);
                    floatCard(
                      id,
                      event.clientX,
                      event.clientY,
                      event.currentTarget,
                    );
                  }}
                  onPointerMove={(event) => {
                    if (
                      event.currentTarget.hasPointerCapture(event.pointerId) &&
                      dragged.current
                    ) {
                      event.preventDefault();
                      setTarget(position(event.clientY));
                      follow(event.clientX, event.clientY);
                    }
                  }}
                  onPointerUp={(event) => {
                    if (
                      event.currentTarget.hasPointerCapture(event.pointerId)
                    ) {
                      event.currentTarget.releasePointerCapture(
                        event.pointerId,
                      );
                      drop(position(event.clientY));
                    }
                  }}
                  onPointerCancel={cancel}
                >
                  <TooltipButton
                    tooltip="Glisser cette carte"
                    aria-label={`Déplacer l’étape ${index + 1}`}
                    aria-describedby={instructions}
                    aria-pressed={dragging === id}
                    className={`${s.icon} ${s.grip}`}
                    disabled={disabled}
                    onPointerDown={(event) => {
                      if (event.button !== 0) return;
                      event.preventDefault();
                      event.currentTarget.setPointerCapture(event.pointerId);
                      begin(id, index);
                      floatCard(
                        id,
                        event.clientX,
                        event.clientY,
                        event.currentTarget,
                      );
                    }}
                    onPointerMove={(event) => {
                      if (
                        event.currentTarget.hasPointerCapture(
                          event.pointerId,
                        ) &&
                        dragged.current
                      ) {
                        event.preventDefault();
                        setTarget(position(event.clientY));
                        follow(event.clientX, event.clientY);
                      }
                    }}
                    onPointerUp={(event) => {
                      if (
                        event.currentTarget.hasPointerCapture(event.pointerId)
                      ) {
                        event.currentTarget.releasePointerCapture(
                          event.pointerId,
                        );
                        drop(position(event.clientY));
                      }
                    }}
                    onPointerCancel={cancel}
                    onKeyDown={(event) => {
                      if (event.key === "Escape") {
                        event.preventDefault();
                        cancel();
                      } else if (event.key === " " || event.key === "Enter") {
                        event.preventDefault();
                        if (dragged.current) drop(target ?? index);
                        else begin(id, index);
                      } else if (
                        dragged.current &&
                        ["ArrowUp", "ArrowDown"].includes(event.key)
                      ) {
                        event.preventDefault();
                        const next = Math.max(
                          0,
                          Math.min(
                            order.length - 1,
                            (target ?? index) +
                              (event.key === "ArrowUp" ? -1 : 1),
                          ),
                        );
                        setTarget(next);
                        setAnnouncement(`Position ${next + 1}.`);
                      }
                    }}
                  >
                    <GripVertical size={18} aria-hidden="true" />
                  </TooltipButton>
                  <span className={s.text}>
                    {task.items.find((item) => item.id === id)!.text}
                  </span>
                  <div className={s.actions}>
                    <TooltipButton
                      tooltip="Monter cette étape"
                      aria-label={`Monter l’étape ${index + 1}`}
                      className={s.icon}
                      disabled={disabled || index === 0}
                      onClick={() => move(index, -1)}
                    >
                      <ArrowUp size={17} />
                    </TooltipButton>
                    <TooltipButton
                      tooltip="Descendre cette étape"
                      aria-label={`Descendre l’étape ${index + 1}`}
                      className={s.icon}
                      disabled={disabled || index === order.length - 1}
                      onClick={() => move(index, 1)}
                    >
                      <ArrowDown size={17} />
                    </TooltipButton>
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <TooltipButton
            tooltip="Confirmer cet ordre"
            aria-label="Confirmer cet ordre"
            className={s.confirm}
            disabled={disabled}
            onClick={() => onChange(JSON.stringify({ order }))}
          >
            <Check size={19} />
          </TooltipButton>
        </>
      ) : (
        task.items.map((item) => (
          <div className={s.classification} key={item.id}>
            <span className={s.statement}>
              <Layers size={16} />
              <InteractiveText text={item.text} />
            </span>
            <div
              className={s.categories}
              role="group"
              aria-label={`Catégorie : ${item.text}`}
            >
              {task.categories?.map((category) => (
                <button
                  type="button"
                  key={category.id}
                  disabled={disabled}
                  aria-pressed={saved?.categories?.[item.id] === category.id}
                  className={
                    saved?.categories?.[item.id] === category.id
                      ? s.selected
                      : ""
                  }
                  onClick={() =>
                    onChange(
                      JSON.stringify({
                        categories: {
                          ...saved?.categories,
                          [item.id]: category.id,
                        },
                      }),
                    )
                  }
                >
                  {saved?.categories?.[item.id] === category.id && (
                    <Check size={14} />
                  )}
                  {category.label}
                </button>
              ))}
            </div>
          </div>
        ))
      )}
    </div>
  );
}
