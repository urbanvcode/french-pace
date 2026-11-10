"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { readMarkLook, subscribeMarkLook, type MarkLookName } from "@/lib/mark-look";
import s from "./SkillEmblem.module.css";

export type EmblemSkill = "listening" | "reading" | "writing";

const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;

/* Listening: a sound wave. Heights rise towards the middle, unevenly, like speech. */
const wave = [26, 40, 62, 46, 84, 64, 106, 78, 122, 96, 130, 96, 118, 74, 102, 58, 80, 44, 32];
/* Reading: lines of a page, one of them the line that answers the question. */
const lines = [196, 176, 208, 150, 192, 168, 116];
const EVIDENCE = 3;
/* Writing: a line of handwriting, tall loops and small ones, then the pen lifts off. */
const tall = "c 21 -12 39 -60 24 -72 c -15 -9 -21 45 6 72";
const small = "c 15 -6 24 -24 12 -27 c -12 -3 -15 27 9 27";
const cursive = `M16 100 ${[tall, small, tall, tall, small, tall].join(" ")} c 12 0 28 -6 40 -14`;

function Listening() {
  return (
    <g>
      {wave.map((height, index) => (
        <rect
          key={index}
          className={`${s.part} ${index % 3 === 1 || (index > 7 && index < 12) ? s.strong : s.quiet} motion-rise`}
          style={order(index)}
          x={10 + index * 12}
          y={75 - height / 2}
          width={6}
          height={height}
          rx={3}
        />
      ))}
    </g>
  );
}

function Reading() {
  return (
    <g>
      <rect className={`${s.part} ${s.highlight} motion-grow`} style={order(lines.length + 1)}
        x={14} y={10 + EVIDENCE * 19 - 5} width={lines[EVIDENCE] + 12} height={18} rx={6} />
      {lines.map((width, index) => (
        <rect
          key={index}
          className={`${s.part} ${index === EVIDENCE ? s.strong : s.quiet} motion-grow`}
          style={order(index)}
          x={20}
          y={10 + index * 19}
          width={width}
          height={8}
          rx={4}
        />
      ))}
    </g>
  );
}

function Writing() {
  return (
    <g>
      <line className={`${s.rule} ${s.quiet}`} x1={8} y1={101} x2={232} y2={101} />
      <line className={`${s.rule} ${s.quiet}`} x1={8} y1={132} x2={232} y2={132} />
      <path
        className={`${s.stroke} ${s.strongStroke} motion-draw`}
        pathLength={100}
        d={cursive}
      />
      <path
        className={`${s.stroke} ${s.quietStroke} motion-draw`}
        style={order(14)}
        pathLength={100}
        d="M30 118 C 80 112, 150 114, 206 110"
      />
      <circle className={`${s.part} ${s.strong} motion-mark`} style={order(18)} cx={218} cy={86} r={6} />
    </g>
  );
}

/**
 * A competence's emblem, for the hero of its landing (12.2): a sound wave for listening, the lines
 * of a page with the answering line marked for reading, a pen stroke for writing. Drawn from
 * tokens, in the competence's colour, or in the page's ink when the learner chose the plain look
 * (« Animations de la file, du son et du tuteur »). It draws itself once on arrival, and again each
 * time `replay` changes, such as when the hero's main action is hovered. Nothing moves while idle,
 * and under reduced motion it is simply there. Decorative: the words beside it say everything.
 */
export default function SkillEmblem({
  skill,
  replay = 0,
  className = "",
}: {
  skill: EmblemSkill;
  replay?: number;
  className?: string;
}) {
  const [look, setLook] = useState<MarkLookName>("lottie");
  useEffect(() => {
    setLook(readMarkLook());
    return subscribeMarkLook(setLook);
  }, []);
  const Drawing = { listening: Listening, reading: Reading, writing: Writing }[skill];
  return (
    <svg
      className={`${s.emblem} ${className}`}
      data-skill={skill}
      data-look={look === "drawn" ? "plain" : "colour"}
      viewBox="0 0 240 150"
      aria-hidden="true"
      focusable="false"
    >
      <Drawing key={replay} />
    </svg>
  );
}
