// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties, ReactNode } from "react";
import type { SkillId } from "@/lib/skill-appearance";
import s from "./SkillDrawing.module.css";

const order = (index: number) => ({ "--i": index }) as CSSProperties;
const VOICE = [18, 34, 26, 52, 78, 44, 92, 60, 100, 70, 40, 84, 56, 30, 46, 22, 14];

/** One quiet drawing per competence, in its colour. It draws itself once when it arrives, then rests. */
const drawings: Record<SkillId, ReactNode> = {
  // A voice, bar by bar.
  listening: VOICE.map((height, index) => <rect key={index} className={s.rise} style={order(index)} x={22 + index * 16.5} y={60 - height / 2} width={8} height={height} rx={4} />),
  // Two turns of a conversation.
  speaking: (
    <>
      <path className={`${s.pop} ${s.soft}`} style={order(0)} d="M58 12h112a20 20 0 0 1 20 20v14a20 20 0 0 1-20 20H88l-18 16V66H58a20 20 0 0 1-20-20V32a20 20 0 0 1 20-20Z" />
      <path className={s.pop} style={order(5)} d="M176 48h68a18 18 0 0 1 18 18v12a18 18 0 0 1-18 18h-6v14l-16-14h-46a18 18 0 0 1-18-18V66a18 18 0 0 1 18-18Z" />
      {[0, 1, 2].map((dot) => (
        <circle key={dot} className={`${s.pop} ${s.paper}`} style={order(9 + dot * 2)} cx={190 + dot * 20} cy={72} r={5} />
      ))}
    </>
  ),
  // A page, and the line that answers.
  reading: [150, 214, 186, 226, 120].map((width, index) => <rect key={index} className={`${s.write} ${index === 2 ? "" : s.soft}`} style={order(index * 3)} x={37} y={10 + index * 22} width={width} height={10} rx={5} />),
  // A line of handwriting.
  writing: (
    <>
      <path className={s.ink} pathLength={1} d="M24 74C40 22 64 18 62 50S38 98 58 94 92 34 106 36 84 92 104 90 134 42 148 46 128 88 148 88 176 52 190 56 178 88 196 86 226 62 272 66" />
      <circle className={s.pop} style={order(16)} cx={278} cy={66} r={7} />
    </>
  ),
  // Pieces that fit together.
  grammar: (
    <>
      <rect className={`${s.fromLeft} ${s.soft}`} style={order(0)} x={24} y={24} width={78} height={72} rx={18} />
      <rect className={s.drop} style={order(6)} x={111} y={24} width={78} height={72} rx={18} />
      <rect className={`${s.fromRight} ${s.soft}`} style={order(0)} x={198} y={24} width={78} height={72} rx={18} />
    </>
  ),
  // Word cards, fanned.
  vocabulary: (
    <>
      <rect className={`${s.fan} ${s.soft}`} style={{ "--turn": "-14deg", "--i": 1 } as CSSProperties} x={110} y={8} width={80} height={104} rx={14} />
      <rect className={`${s.fan} ${s.soft}`} style={{ "--turn": "14deg", "--i": 3 } as CSSProperties} x={110} y={8} width={80} height={104} rx={14} />
      <rect className={s.pop} style={order(5)} x={110} y={8} width={80} height={104} rx={14} />
      <rect className={`${s.write} ${s.paper}`} style={order(10)} x={126} y={44} width={48} height={8} rx={4} />
      <rect className={`${s.write} ${s.paper}`} style={order(13)} x={126} y={62} width={30} height={8} rx={4} />
    </>
  ),
};

export default function SkillDrawing({ skill }: { skill: SkillId }) {
  return (
    <svg className={s.drawing} viewBox="0 0 300 120" aria-hidden="true">
      {drawings[skill]}
    </svg>
  );
}
