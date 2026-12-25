// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties, ReactNode } from "react";
import s from "./UpdateDrawing.module.css";

const at = (index: number) => ({ "--i": index }) as CSSProperties;
/** One small drawing per change: what is new, seen rather than told. Each draws itself once. */
const drawings: Record<string, ReactNode> = {
  // What goes, and the little word that comes in its place.
  lesson: (
    <>
      <rect className={`${s.pop} ${s.soft}`} style={at(0)} x={20} y={52} width={62} height={46} rx={14} />
      <rect className={`${s.pop} ${s.half}`} style={at(2)} x={90} y={52} width={84} height={46} rx={14} />
      <path className={s.line} style={at(5)} pathLength={1} d="M100 75h64" />
      <path className={s.line} style={at(7)} pathLength={1} d="M188 75h26m-9-9 9 9-9 9" />
      <circle className={`${s.rise} ${s.full}`} style={at(10)} cx={252} cy={75} r={28} />
      <path className={`${s.rise} ${s.tickBig} ${s.white}`} style={at(11)} d="m240 65 12 15m12-15-18 26" />
    </>
  ),
  // The days of a week, each with its story, up to the goal.
  path: (
    <>
      {[0, 1, 2, 3].map((index) => (
        <g key={index} className={s.pop} style={at(index * 2)}>
          <rect className={index ? s.paper : s.full} x={18 + index * 58} y={92 - index * 20} width={50} height={46 + index * 6} rx={12} />
          <rect className={index ? s.half : s.paper} x={28 + index * 58} y={104 - index * 20} width={30} height={7} rx={3.500} />
          <rect className={s.soft} x={28 + index * 58} y={117 - index * 20} width={20} height={7} rx={3.500} />
        </g>
      ))}
      <path className={`${s.rise} ${s.ring}`} style={at(10)} d="M264 62V18" />
      <path className={`${s.rise} ${s.full}`} style={at(11)} d="M264 18h28l-8 11 8 11h-28Z" />
    </>
  ),
  // A pile of cards, the first one with its word.
  words: (
    <>
      <rect className={`${s.pop} ${s.soft}`} style={at(0)} x={92} y={16} width={132} height={104} rx={18} transform="rotate(8 158 68)" />
      <rect className={`${s.pop} ${s.half}`} style={at(2)} x={86} y={20} width={132} height={104} rx={18} transform="rotate(-5 152 72)" />
      <rect className={`${s.pop} ${s.paper}`} style={at(4)} x={84} y={24} width={132} height={104} rx={18} />
      <rect className={`${s.pop} ${s.full}`} style={at(7)} x={100} y={44} width={78} height={18} rx={9} />
      <rect className={`${s.pop} ${s.soft}`} style={at(8)} x={100} y={72} width={98} height={8} rx={4} />
      <rect className={`${s.pop} ${s.half}`} style={at(9)} x={100} y={94} width={62} height={18} rx={9} />
    </>
  ),
  // Seven documents, from the shortest to the longest.
  seven: <>{[22, 30, 38, 46, 66, 76, 108].map((height, index) => <rect key={height} className={`${s.pop} ${index < 4 ? s.half : index < 6 ? s.soft : s.full}`} style={at(index * 2)} x={30 + index * 36} y={132 - height} width={26} height={height} rx={9} />)}</>,
  // Two people, one answering the other.
  speak: (
    <>
      <path className={`${s.pop} ${s.soft}`} style={at(0)} d="M40 16h112a18 18 0 0 1 18 18v22a18 18 0 0 1-18 18H74L52 92V74H40a18 18 0 0 1-18-18V34a18 18 0 0 1 18-18Z" />
      <path className={`${s.pop} ${s.full}`} style={at(5)} d="M150 62h110a18 18 0 0 1 18 18v22a18 18 0 0 1-18 18h-12v18l-22-18h-76a18 18 0 0 1-18-18V80a18 18 0 0 1 18-18Z" />
      <rect className={`${s.pop} ${s.half}`} style={at(3)} x={42} y={34} width={90} height={9} rx={4.500} />
      <rect className={`${s.pop} ${s.half}`} style={at(3)} x={42} y={50} width={56} height={9} rx={4.500} />
      {[0, 1, 2, 3, 4].map((index) => <rect key={index} className={`${s.pop} ${s.paper}`} style={at(8 + index)} x={164 + index * 20} y={91 - [9, 17, 12, 20, 8][index]} width={9} height={[18, 34, 24, 40, 16][index]} rx={4.500} />)}
    </>
  ),
  // The path of a workshop: stops, a line, the ring on the one you are on.
  workshop: (
    <>
      <path className={s.line} pathLength={1} d="M46 75H254" />
      {[46, 98, 150, 202, 254].map((x, index) => <circle key={x} className={`${s.pop} ${index < 2 ? s.full : index === 2 ? s.paper : s.soft}`} style={at(index * 2)} cx={x} cy={75} r={index === 2 ? 21 : 16} />)}
      <circle className={`${s.pop} ${s.ring}`} style={at(9)} cx={150} cy={75} r={28} />
      {[46, 98].map((x, index) => <path key={x} className={`${s.pop} ${s.tick}`} style={at(3 + index * 2)} d={`m${x - 7} 75 5 5 9-10`} />)}
      <path className={`${s.pop} ${s.full}`} style={at(10)} d="M144 65.500v19l15-9.500Z" />
    </>
  ),
  // A window that shrinks to a pill at the foot.
  popup: (
    <>
      <rect className={`${s.pop} ${s.soft}`} style={at(0)} x={50} y={14} width={200} height={76} rx={16} />
      <rect className={`${s.pop} ${s.full}`} style={at(3)} x={68} y={34} width={86} height={11} rx={5.500} />
      <rect className={`${s.pop} ${s.half}`} style={at(4)} x={68} y={56} width={126} height={9} rx={4.500} />
      <rect className={`${s.rise} ${s.paper}`} style={at(8)} x={92} y={102} width={116} height={36} rx={18} />
      <circle className={`${s.rise} ${s.ring}`} style={at(8)} cx={112} cy={120} r={11} pathLength={1} strokeDasharray=".68 1" />
      <rect className={`${s.rise} ${s.full}`} style={at(9)} x={134} y={116} width={56} height={8} rx={4} />
    </>
  ),
  // Three rings, further and further.
  rings: (
    <>
      {[[66, 0.25], [150, 0.62], [234, 1]].map(([x, share], index) => (
        <g key={x} className={s.pop} style={at(index * 3)}>
          <circle className={index === 2 ? s.soft : s.track} cx={x} cy={75} r={30} />
          <circle className={s.ring} cx={x} cy={75} r={30} pathLength={1} strokeDasharray={`${share} 1`} transform={`rotate(-90 ${x} 75)`} />
        </g>
      ))}
      <path className={`${s.pop} ${s.tickBig}`} style={at(9)} d="m222 76 8 8 16-18" />
    </>
  ),
  // A sentence whose wrong word is mended in place.
  correction: (
    <>
      <rect className={`${s.pop} ${s.soft}`} style={at(0)} x={34} y={26} width={232} height={98} rx={20} />
      <rect className={`${s.pop} ${s.half}`} style={at(2)} x={56} y={50} width={62} height={11} rx={5.500} />
      <rect className={`${s.pop} ${s.half}`} style={at(3)} x={188} y={50} width={54} height={11} rx={5.500} />
      <rect className={`${s.pop} ${s.paper}`} style={at(5)} x={124} y={41} width={58} height={29} rx={10} />
      <path className={s.line} style={at(8)} pathLength={1} d="M132 55.500h42" />
      <rect className={`${s.rise} ${s.full}`} style={at(11)} x={124} y={80} width={86} height={26} rx={13} />
      <path className={`${s.rise} ${s.tick}`} style={at(12)} d="m159 93 5 5 9-10" />
    </>
  ),
  // The two big doors of the new menu, and the rail.
  menu: (
    <>
      <rect className={`${s.pop} ${s.paper}`} style={at(0)} x={58} y={12} width={184} height={126} rx={20} />
      <rect className={`${s.pop} ${s.half}`} style={at(3)} x={72} y={26} width={74} height={54} rx={14} />
      <rect className={`${s.pop} ${s.full}`} style={at(5)} x={154} y={26} width={74} height={54} rx={14} />
      {[0, 1, 2, 3].map((index) => <g key={index} className={s.pop} style={at(7 + index)}><circle className={s.full} cx={82 + (index % 2) * 82} cy={99 + Math.floor(index / 2) * 20} r={5} /><rect className={s.soft} x={94 + (index % 2) * 82} y={95 + Math.floor(index / 2) * 20} width={44} height={8} rx={4} /></g>)}
    </>
  ),
};
export default function UpdateDrawing({ name }: { name: string }) {
  return <svg className={s.drawing} viewBox="0 0 300 150" aria-hidden="true">{drawings[name]}</svg>;
}
