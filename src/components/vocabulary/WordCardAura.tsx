"use client";

import { useEffect, useRef } from "react";
import { skillTones } from "@/lib/skill-appearance";
import { useWordCardAura } from "@/lib/word-card-aura";

/* Smoke behind the word card header's glass: many faint skill-colour puffs
   carried by a slow swirling flow, drawn to a low-resolution canvas that CSS
   blurs and a frosted layer diffuses. The pointer does not attract the smoke;
   it pushes puffs aside and drags them along its path, stirring the field. */
const colours = () => {
  const tone = document.documentElement.dataset.theme === "dark" ? "dark" : "light";
  // The sixth puff is the aura violet, read from the token so the canvas follows the theme.
  const violet = getComputedStyle(document.documentElement)
    .getPropertyValue("--aura-violet")
    .trim();
  return [
    skillTones.listening[tone],
    skillTones.speaking[tone],
    skillTones.listening[tone],
    skillTones.grammar[tone],
    skillTones.grammar[tone],
    violet,
  ];
};
const PUFFS_PER_COLOR = 3;
const SCALE = 0.25;
// The canvas overhangs the header on every side (see .word-card-aura-field)
// so its blurred edges never fade inside the visible area.
const BLEED = 0.12;
const SPAN = 1 + BLEED * 2;

type Puff = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  homeX: number;
  homeY: number;
  radius: number;
  rgb: string;
  phase: number;
};

function hexToRgb(hex: string) {
  const value = parseInt(hex.slice(1), 16);
  return `${(value >> 16) & 255}, ${(value >> 8) & 255}, ${value & 255}`;
}

function choosePalette(): string[] {
  const shuffled = colours();
  for (let index = shuffled.length - 1; index > 0; index--) {
    const swapIndex = Math.floor(Math.random() * (index + 1));
    [shuffled[index], shuffled[swapIndex]] = [
      shuffled[swapIndex],
      shuffled[index],
    ];
  }
  return shuffled.slice(0, 2);
}

function createPuffs(): Puff[] {
  const palette = choosePalette();
  return palette.flatMap((color, colorIndex) =>
    Array.from({ length: PUFFS_PER_COLOR }, (_, index) => {
      // Spread each colour across the width so no hue pools in one place.
      const homeX =
        (colorIndex + index * palette.length + 0.5) /
        (palette.length * PUFFS_PER_COLOR);
      const homeY = 0.2 + ((colorIndex * 7 + index * 3) % 10) / 14;
      return {
        x: homeX,
        y: homeY,
        vx: 0,
        vy: 0,
        homeX,
        homeY,
        radius: 0.17 + ((colorIndex + index * 5) % 4) * 0.035,
        rgb: hexToRgb(color),
        phase: colorIndex * 1.9 + index * 2.7,
      };
    }),
  );
}

export default function WordCardAura() {
  return useWordCardAura() ? <SmokeField /> : null;
}

function SmokeField() {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    const host = canvas?.closest<HTMLElement>(".lexical-head");
    const context = canvas?.getContext("2d");
    if (!canvas || !host || !context) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const puffs = createPuffs();
    // Pointer and its velocity in header-relative units (0..1).
    const pointer = { x: 0, y: 0, vx: 0, vy: 0, inside: false };
    let aspect = 1;
    let frame = 0;
    let last = performance.now();

    const resize = () => {
      const rect = host.getBoundingClientRect();
      canvas.width = Math.max(1, Math.round(rect.width * SPAN * SCALE));
      canvas.height = Math.max(1, Math.round(rect.height * SPAN * SCALE));
      aspect = rect.width / Math.max(rect.height, 1);
    };
    const observer = new ResizeObserver(() => {
      resize();
      if (reduced.matches) draw();
    });
    observer.observe(host);
    resize();

    const onMove = (event: PointerEvent) => {
      if (event.pointerType === "touch") return;
      const rect = host.getBoundingClientRect();
      const x = (event.clientX - rect.left) / rect.width;
      const y = (event.clientY - rect.top) / rect.height;
      if (pointer.inside) {
        pointer.vx = pointer.vx * 0.5 + (x - pointer.x) * 0.5;
        pointer.vy = pointer.vy * 0.5 + (y - pointer.y) * 0.5;
      }
      pointer.x = x;
      pointer.y = y;
      pointer.inside = true;
    };
    const onLeave = () => {
      pointer.inside = false;
    };

    const draw = () => {
      const { width, height } = canvas;
      context.clearRect(0, 0, width, height);
      for (const puff of puffs) {
        const radius = (puff.radius / SPAN) * width;
        const cx = ((puff.x + BLEED) / SPAN) * width;
        const cy = ((puff.y + BLEED) / SPAN) * height;
        const gradient = context.createRadialGradient(cx, cy, 0, cx, cy, radius);
        gradient.addColorStop(0, `rgba(${puff.rgb}, 0.34)`);
        gradient.addColorStop(0.45, `rgba(${puff.rgb}, 0.16)`);
        gradient.addColorStop(1, `rgba(${puff.rgb}, 0)`);
        context.fillStyle = gradient;
        context.fillRect(0, 0, width, height);
      }
    };

    const step = (now: number) => {
      const dt = Math.min((now - last) / 16.7, 3);
      last = now;
      const t = now / 1000;

      for (const puff of puffs) {
        // Slow swirling flow: a pair of drifting sine fields reads as smoke.
        const flowX = Math.sin(puff.y * 5.1 + t * 0.23 + puff.phase) + Math.sin(puff.y * 2.3 - t * 0.17);
        const flowY = Math.cos(puff.x * 4.3 - t * 0.19 + puff.phase) * 0.7;
        puff.vx += flowX * 0.00005 * dt;
        puff.vy += flowY * 0.00008 * dt;
        // A loose tether keeps the field spread across the header.
        puff.vx += (puff.homeX - puff.x) * 0.00012 * dt;
        puff.vy += (puff.homeY - puff.y) * 0.00018 * dt;

        if (pointer.inside) {
          const dx = (puff.x - pointer.x) * aspect;
          const dy = puff.y - pointer.y;
          const distance = Math.hypot(dx, dy);
          const reach = 0.9;
          if (distance < reach) {
            const falloff = (1 - distance / reach) ** 2;
            const safe = Math.max(distance, 0.05);
            // Push aside, curl around the cursor, and drag along its path.
            puff.vx += ((dx / safe) * 0.0011 - (dy / safe) * 0.0005) * falloff * dt;
            puff.vy += ((dy / safe) * 0.0011 + (dx / safe) * 0.0005) * falloff * dt;
            puff.vx += pointer.vx * 0.06 * falloff;
            puff.vy += pointer.vy * 0.06 * falloff;
          }
        }

        puff.vx *= 0.965 ** dt;
        puff.vy *= 0.965 ** dt;
        puff.x += puff.vx * dt;
        puff.y += puff.vy * dt;
      }
      pointer.vx *= 0.85;
      pointer.vy *= 0.85;

      draw();
      frame = requestAnimationFrame(step);
    };

    host.addEventListener("pointermove", onMove);
    host.addEventListener("pointerleave", onLeave);
    if (reduced.matches) draw();
    else frame = requestAnimationFrame(step);
    return () => {
      cancelAnimationFrame(frame);
      observer.disconnect();
      host.removeEventListener("pointermove", onMove);
      host.removeEventListener("pointerleave", onLeave);
    };
  }, []);

  return (
    <div className="word-card-aura" aria-hidden="true">
      <canvas ref={canvasRef} className="word-card-aura-field" />
      <div className="word-card-aura-glass" />
    </div>
  );
}
