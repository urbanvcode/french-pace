// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties } from "react";
import { depth, Frame, Layer, Niche, Sparrow } from "./parts";
import s from "./skill-graphics.module.css";

type StateProps = { quiet?: boolean };
const order = (value: number) => ({ "--motion-order": value }) as CSSProperties;

/** Nothing here yet: the sparrow waits on a wire while a blank sheet drifts by. */
export function EmptyState({ quiet }: StateProps) {
  return (
    <Frame name="empty" quiet={quiet}>
      <Niche>
        <circle cx="180" cy="214" r="84" className={`${s.f2} ${s.layer}`} style={depth(1)} />
      </Niche>
      <Layer order={2} shift={1}>
        <g className={s.drift}>
          <path d="M236 82 276 94 262 142 222 130Z" className={s.f3} />
          <path d="M234 100 262 108M230 112 258 120" strokeWidth="2.6" className={`${s.s1} ${s.fine}`} />
        </g>
      </Layer>
      <path d="M26 252C110 276 250 276 334 252" strokeWidth="3.4" className={s.s4} />
      <Sparrow x={172} y={270} scale={1.5} order={3} />
    </Frame>
  );
}

/** Well done: the sparrow on a paper rosette. */
function rosette(cx: number, cy: number, r: number, bumps: number) {
  const step = (Math.PI * 2) / bumps;
  const point = (at: number) =>
    `${(cx + Math.cos(at) * r).toFixed(1)} ${(cy + Math.sin(at) * r).toFixed(1)}`;
  const radius = (r * step * 0.56).toFixed(1);
  let d = `M${point(0)}`;
  for (let i = 1; i <= bumps; i++) d += `A${radius} ${radius} 0 0 1 ${point(i * step)}`;
  return `${d}Z`;
}

export function SuccessState({ quiet }: StateProps) {
  return (
    <Frame name="success" quiet={quiet}>
      <Niche />
      <Layer order={1}>
        <path d="M138 238 106 346 140 324 168 346 186 250Z" className={s.f4} />
        <path d="M222 238 254 346 220 324 192 346 174 250Z" className={s.f3} />
      </Layer>
      <Layer order={2}>
        <g className={s.mark}>
          <path d={rosette(180, 164, 104, 18)} className={s.f3} />
          <circle cx="180" cy="164" r="84" className={s.f1} />
          <circle cx="180" cy="164" r="76" strokeWidth="2.4" strokeDasharray="1 9" className={`${s.s4} ${s.fine}`} />
        </g>
      </Layer>
      <Sparrow x={174} y={226} scale={1.55} order={4} glance={1} />
    </Frame>
  );
}

/** Something went wrong: a small passing rain, and the sparrow is fine under its umbrella. */
export function ErrorState({ quiet }: StateProps) {
  const drops = [
    [88, 118],
    [134, 136],
    [226, 136],
    [272, 118],
    [76, 186],
    [284, 186],
  ];
  return (
    <Frame name="error" quiet={quiet}>
      <Niche>
        <rect x="48" y="296" width="264" height="44" className={`${s.f2} ${s.layer}`} style={depth(1)} />
      </Niche>
      <g className={s.layer} style={depth(3)}>
        {drops.map(([x, y], i) => (
          <path
            key={x + y}
            d={`M${x} ${y}L${x - 6} ${y + 20}`}
            strokeWidth="5"
            className={`${s.s3} ${s.pulse}`}
            style={order(i)}
          />
        ))}
      </g>
      <Layer order={2}>
        <path
          d="M104 112A32 32 0 0 1 112 49 50 50 0 0 1 204 40 40 40 0 0 1 262 64 25 25 0 0 1 256 112Z"
          className={s.f3}
        />
      </Layer>
      <Layer order={4}>
        <path d="M180 148V296" strokeWidth="4" className={s.s4} />
        <path
          d="M98 216A82 72 0 0 1 262 216C252 204 236 204 225 216 214 204 196 204 180 216 164 204 146 204 135 216 124 204 108 204 98 216Z"
          className={s.f5}
        />
        <circle cx="180" cy="145" r="4.5" className={s.f5} />
      </Layer>
      <Layer order={5} shift={1} shade={false}>
        <ellipse cx="252" cy="312" rx="36" ry="6" className={s.f3} />
      </Layer>
      <Sparrow x={158} y={298} scale={1.08} order={6} glance={2} />
    </Frame>
  );
}
