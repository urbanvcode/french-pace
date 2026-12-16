// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState, type CSSProperties } from "react";
import { emblemWord } from "@/lib/emblem-words";
import { readMarkLook, subscribeMarkLook, type MarkLookName } from "@/lib/mark-look";
import s from "./SkillEmblem.module.css";

export type EmblemSkill = "listening" | "reading" | "writing";

const order = (n: number) => ({ "--motion-order": n }) as CSSProperties;

/* Listening: a sound wave. Heights rise towards the middle, unevenly, like speech. */
const wave = [26, 40, 62, 46, 84, 64, 106, 78, 122, 96, 130, 96, 118, 74, 102, 58, 80, 44, 32];
/* Reading: lines of a page, one of them the line that answers the question. */
const lines = [196, 176, 208, 150, 192, 168, 116];
const EVIDENCE = 3;
/* The writing emblem's word follows the language set on the page (`data-flag-set`), French when unset. */
const readFlagSet = () => document.documentElement.dataset.flagSet;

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

/* Writing: a word written by hand in one stroke, the pen's dot leading it, then underlined. */
function Writing({ set }: { set?: string }) {
  const { word, path, marks } = emblemWord(set);
  return (
    <g data-word={word}>
      <line className={`${s.rule} ${s.quiet}`} x1={8} y1={101} x2={232} y2={101} />
      <path className={`${s.stroke} ${s.strongStroke} motion-draw`} pathLength={100} d={path} />
      {marks.map(([cx, cy]) => (
        <circle key={`${cx}-${cy}`} className={`${s.part} ${s.strong} motion-mark`} style={order(30)} cx={cx} cy={cy} r={3.5} />
      ))}
      <path
        className={`${s.stroke} ${s.quietStroke} motion-draw`}
        style={order(32)}
        pathLength={100}
        d="M24 122 C 80 117, 150 119, 214 114"
      />
      <circle
        className={`${s.pen} ${s.strong} motion-pen`}
        style={{ offsetPath: `path("${path}")` } as CSSProperties}
        r={6}
      />
    </g>
  );
}

/**
 * A competence's emblem, for the hero of its landing (12.2): a sound wave for listening, the lines
 * of a page with the answering line marked for reading, a word written by hand for writing (« Bonjour »,
 * from the language set: see lib/emblem-words.ts). Drawn from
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
  const [set, setSet] = useState<string | undefined>();
  useEffect(() => {
    setLook(readMarkLook());
    setSet(readFlagSet());
    return subscribeMarkLook(setLook);
  }, []);
  return (
    <svg
      className={`${s.emblem} ${className}`}
      data-skill={skill}
      data-look={look === "drawn" ? "plain" : "colour"}
      viewBox="0 0 240 150"
      aria-hidden="true"
      focusable="false"
    >
      {skill === "listening" ? (
        <Listening key={replay} />
      ) : skill === "reading" ? (
        <Reading key={replay} />
      ) : (
        <Writing key={replay} set={set} />
      )}
    </svg>
  );
}
