// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties } from "react";
import { depth, Frame, Layer, Niche, Sparrow } from "./parts";
import s from "./skill-graphics.module.css";

type SceneProps = { quiet?: boolean };
const order = (value: number) => ({ "--motion-order": value }) as CSSProperties;

/* Compréhension écrite: reading on an open book, the rooftops rising from its pages. */
function House({ x, w, h, base = 340 }: { x: number; w: number; h: number; base?: number }) {
  const top = base - h;
  const columns = Math.max(2, Math.round(w / 24));
  const gap = w / columns;
  return (
    <g>
      <rect x={x + w * 0.68} y={top - 36} width="12" height="22" className={s.f3} />
      <rect x={x + w * 0.68 - 2} y={top - 38} width="16" height="4" className={s.f3} />
      <path d={`M${x - 3} ${top}L${x + 7} ${top - 24}H${x + w - 7}L${x + w + 3} ${top}Z`} className={s.f4} />
      <rect x={x} y={top} width={w} height={h} className={s.f3} />
      {Array.from({ length: columns }, (_, i) => {
        const cx = x + gap * (i + 0.5);
        return (
          <g key={i} className={s.fine}>
            <path
              d={`M${cx - 5} ${top - 5}V${top - 13}A5 5 0 0 1 ${cx + 5} ${top - 13}V${top - 5}Z`}
              className={s.f1}
            />
            <rect x={cx - 5} y={top + 12} width="10" height="22" rx="1" className={s.f1} />
            <rect x={cx - 5} y={top + 44} width="10" height="22" rx="1" className={s.f1} />
            <rect x={cx - 5} y={top + 76} width="10" height="22" rx="1" className={s.f1} />
          </g>
        );
      })}
    </g>
  );
}

export function ReadingScene({ quiet }: SceneProps) {
  return (
    <Frame name="reading" quiet={quiet}>
      <Niche floor={318}>
        <circle cx="244" cy="86" r="30" className={`${s.f3} ${s.layer}`} style={depth(1)} />
        <path
          d="M48 176H74V156L86 142H118L130 156V190H158V148L168 138H206L216 148V172H262V152L272 142H312V340H48Z"
          className={`${s.f2} ${s.layer}`}
          style={depth(2)}
        />
        <Layer order={3}>
          <House x={36} w={82} h={146} />
          <House x={216} w={104} h={134} />
          <House x={118} w={98} h={108} />
        </Layer>
      </Niche>
      <Layer order={5} shift={2.4}>
        <path
          d="M22 270V338C86 326 146 330 180 350 214 330 274 326 338 338V270C274 262 214 268 180 286 146 268 86 262 22 270Z"
          className={s.f4}
        />
        <path d="M180 278C150 258 90 250 32 260V326C90 318 150 324 180 342Z" className={s.f5} />
        <path d="M180 278C210 258 270 250 328 260V326C270 318 210 324 180 342Z" className={s.f5} />
        <path d="M180 278V342" strokeWidth="1.6" className={s.s3} />
        <path
          d="M54 278C88 274 122 277 156 291M54 292C88 288 122 291 156 305M54 306C88 302 112 304 132 310M204 291C238 277 272 274 306 278M204 305C238 291 272 288 306 292M228 310C248 304 272 302 306 306"
          strokeWidth="3"
          className={`${s.s3} ${s.fine}`}
        />
      </Layer>
      <Sparrow x={112} y={258} glance={1} />
    </Frame>
  );
}

/* Expression orale: two sparrows talking at a café table, under the awning. */
export function SpeakingScene({ quiet }: SceneProps) {
  const stripes = [48, 86, 124, 162, 200, 238, 276];
  return (
    <Frame name="speaking" quiet={quiet}>
      <Niche>
        <rect x="48" y="282" width="264" height="58" className={`${s.f2} ${s.layer}`} style={depth(1)} />
        <Layer order={2}>
          {stripes.map((x, i) => (
            <path
              key={x}
              d={`M${x} 62H${x + 38}V112A19 19 0 0 1 ${x} 112Z`}
              className={i % 2 ? s.f3 : s.f5}
            />
          ))}
        </Layer>
      </Niche>
      <Layer order={3}>
        <path d="M173 296H187V332C187 338 214 338 214 344H146C146 338 173 338 173 332Z" className={s.f4} />
        <rect x="62" y="286" width="236" height="11" rx="5.5" className={s.f4} />
      </Layer>
      <Layer order={4}>
        <g className={s.swell}>
          <path
            d="M112 150H176A24 24 0 0 1 200 174V192A24 24 0 0 1 176 216H138L116 236 118 216H112A24 24 0 0 1 88 192V174A24 24 0 0 1 112 150Z"
            className={s.f5}
          />
          <g className={s.fine}>
            <circle cx="122" cy="183" r="5" className={s.f3} />
            <circle cx="144" cy="183" r="5" className={s.f3} />
            <circle cx="166" cy="183" r="5" className={s.f3} />
          </g>
        </g>
      </Layer>
      <Layer order={5}>
        <path
          d="M212 192H250A18 18 0 0 1 268 210V222A18 18 0 0 1 250 240H246L248 256 230 240H212A18 18 0 0 1 194 222V210A18 18 0 0 1 212 192Z"
          className={s.f3}
        />
        <path
          d="M212 216C218 208 224 224 231 216S244 208 250 216"
          strokeWidth="3"
          className={`${s.s1} ${s.fine}`}
        />
      </Layer>
      <Layer order={6}>
        <path d="M168 270H192V278C192 283 188 286 183 286H177C172 286 168 283 168 278Z" className={s.f5} />
        <path d="M192 272C199 271 199 280 191 280" strokeWidth="2.4" className={s.s5} />
      </Layer>
      <Sparrow x={104} y={286} scale={0.92} order={7} />
      <Sparrow x={256} y={286} scale={0.82} flip order={8} glance={3} />
    </Frame>
  );
}

/* Compréhension orale: the morning radio on a wrought-iron balcony, the sparrow listening. */
export function ListeningScene({ quiet }: SceneProps) {
  const bars = [52, 76, 100, 124, 148, 172, 196, 220, 244, 268, 292];
  return (
    <Frame name="listening" quiet={quiet}>
      <Niche>
        <g className={`${s.layer} ${s.fine}`} style={depth(1)}>
          <path d="M180 32V340M48 132H312" strokeWidth="5" className={s.s2} />
        </g>
        <circle cx="116" cy="102" r="30" className={`${s.f2} ${s.layer}`} style={depth(1)} />
      </Niche>
      <Layer order={3}>
        <path d="M196 176C196 148 256 148 256 176" strokeWidth="5" className={s.s4} />
        <path d="M264 176 294 108" strokeWidth="3.4" className={s.s4} />
        <circle cx="295" cy="106" r="4.5" className={s.f4} />
        <rect x="172" y="174" width="110" height="74" rx="14" className={s.f5} />
        <circle cx="208" cy="211" r="24" className={s.f3} />
        <g className={s.fine}>
          <circle cx="208" cy="211" r="14" strokeWidth="3" className={s.s5} />
          <circle cx="208" cy="211" r="4.5" className={s.f5} />
          <rect x="246" y="190" width="24" height="10" rx="3" className={s.f3} />
        </g>
        <circle cx="258" cy="222" r="9" className={s.f3} />
      </Layer>
      <g className={s.layer} style={depth(4)}>
        <path d="M156 182Q146 208 156 234" strokeWidth="4.5" className={`${s.s4} ${s.pulse}`} style={order(0)} />
        <path d="M140 170Q124 208 140 246" strokeWidth="4.5" className={`${s.s3} ${s.pulse}`} style={order(2)} />
      </g>
      <Layer order={5} shift={2.4}>
        {bars.map((x) => (
          <path key={x} d={`M${x} 256V330`} strokeWidth="3" className={s.s4} />
        ))}
        <g className={s.fine}>
          {bars.slice(0, -1).map((x, i) =>
            i % 2 ? null : (
              <path
                key={x}
                d={`M${x} 292C${x + 8} 276 ${x + 16} 276 ${x + 24} 292 ${x + 16} 308 ${x + 8} 308 ${x} 292Z`}
                strokeWidth="3"
                className={s.s4}
              />
            ),
          )}
        </g>
        <rect x="26" y="246" width="308" height="11" rx="5.5" className={s.f5} />
        <rect x="36" y="326" width="288" height="9" rx="4.5" className={s.f4} />
      </Layer>
      <Sparrow x={88} y={247} glance={2} />
    </Frame>
  );
}

/* Expression écrite: a letter on the desk, a fountain pen, and the sparrow on the inkwell. */
export function WritingScene({ quiet }: SceneProps) {
  return (
    <Frame name="writing" quiet={quiet}>
      <Niche>
        <circle cx="106" cy="104" r="30" className={`${s.f2} ${s.layer}`} style={depth(1)} />
        <rect x="48" y="284" width="264" height="56" className={`${s.f2} ${s.layer}`} style={depth(1)} />
      </Niche>
      <Layer order={3}>
        <g transform="rotate(3 200 200)">
          <rect x="122" y="104" width="156" height="186" rx="5" className={s.f5} />
          <g className={s.fine}>
            <path
              d="M142 134C148 126 154 142 160 134S172 126 178 134 190 142 196 134"
              strokeWidth="3.4"
              className={s.s3}
            />
            <path
              d="M142 162C152 154 160 170 170 162S188 154 198 162 216 170 226 162 248 154 258 162M142 190C152 182 160 198 170 190S188 182 198 190 216 198 226 190 248 182 258 190M142 218C152 210 160 226 170 218S188 210 198 218"
              strokeWidth="3.4"
              className={s.s3}
            />
          </g>
        </g>
      </Layer>
      <Layer order={5} shift={2.4}>
        <g className={s.drift}>
          <path d="M312 72 326 86 240 196 222 208 226 186Z" className={s.f4} />
          <path d="M240 196 222 208 226 186Z" className={s.f3} />
          <path d="M300 86 314 100" strokeWidth="4" className={s.s5} />
        </g>
      </Layer>
      <Layer order={4}>
        <rect x="58" y="240" width="60" height="44" rx="11" className={s.f4} />
        <rect x="74" y="230" width="28" height="12" rx="3" className={s.f3} />
      </Layer>
      <Layer order={2} shift={1}>
        <rect x="24" y="284" width="312" height="10" rx="5" className={s.f4} />
      </Layer>
      <Sparrow x={86} y={231} scale={0.86} glance={1} />
    </Frame>
  );
}

/* Grammaire: a school slate with one accented letter, the sparrow on its frame. */
export function GrammarScene({ quiet }: SceneProps) {
  return (
    <Frame name="grammar" quiet={quiet}>
      <Niche>
        <rect x="48" y="272" width="264" height="68" className={`${s.f2} ${s.layer}`} style={depth(1)} />
      </Niche>
      <Layer order={2} shift={1} shade={false}>
        <path d="M122 118 180 64 238 118" strokeWidth="3" className={`${s.s3} ${s.fine}`} />
        <circle cx="180" cy="62" r="4.5" className={`${s.f4} ${s.fine}`} />
      </Layer>
      <Layer order={3}>
        <rect x="74" y="112" width="212" height="188" rx="12" className={s.f4} />
        <rect x="88" y="126" width="184" height="160" rx="4" className={s.f2} />
      </Layer>
      <g className={s.layer} style={depth(4)}>
        <path
          d="M142 222H218C218 198 202 182 180 182 158 182 140 200 140 224 140 248 158 266 182 266 198 266 210 260 218 250"
          strokeWidth="12"
          className={s.s5}
        />
        <path d="M172 164 194 140" strokeWidth="12" className={s.s5} />
      </g>
      <Layer order={5}>
        <rect x="58" y="298" width="244" height="10" rx="5" className={s.f5} />
        <rect x="226" y="289" width="36" height="9" rx="2.5" className={s.f1} />
      </Layer>
      <Sparrow x={118} y={112} scale={0.86} order={6} glance={2} />
    </Frame>
  );
}

/* Vocabulaire: a market crate where everything has its name, on a small tag. */
function Tag({ x, y, angle, wave }: { x: number; y: number; angle: number; wave: string }) {
  return (
    <g transform={`rotate(${angle} ${x} ${y + 64})`}>
      <path d={`M${x} ${y + 30}V${y + 74}`} strokeWidth="3" className={s.s4} />
      <rect x={x - 30} y={y} width="60" height="34" rx="6" className={s.f5} />
      <path d={wave} transform={`translate(${x - 19} ${y + 17})`} strokeWidth="3" className={`${s.s3} ${s.fine}`} />
    </g>
  );
}

export function VocabularyScene({ quiet }: SceneProps) {
  return (
    <Frame name="vocabulary" quiet={quiet}>
      <Niche>
        <circle cx="240" cy="92" r="30" className={`${s.f2} ${s.layer}`} style={depth(1)} />
        <rect x="48" y="294" width="264" height="46" className={`${s.f2} ${s.layer}`} style={depth(1)} />
      </Niche>
      <Layer order={3}>
        <circle cx="150" cy="222" r="33" className={s.f3} />
        <circle cx="262" cy="224" r="31" className={s.f3} />
        <path
          d="M206 170C196 170 196 184 193 196 188 208 174 216 174 234 174 252 190 262 206 262 222 262 238 252 238 234 238 216 224 208 219 196 216 184 216 170 206 170Z"
          className={s.f4}
        />
        <path d="M206 170C206 162 210 156 216 152" strokeWidth="3.4" className={s.s4} />
      </Layer>
      <Layer order={4} shift={1}>
        <g className={s.drift}>
          <Tag x={150} y={120} angle={-7} wave="M0 0C6-7 12 7 19 0S32-7 38 0" />
        </g>
        <Tag x={262} y={128} angle={6} wave="M0 0C6-7 12 7 19 0S32-7 38 0" />
      </Layer>
      <Layer order={5} shift={2.4}>
        <rect x="58" y="252" width="244" height="20" rx="3" className={s.f5} />
        <rect x="58" y="278" width="244" height="20" rx="3" className={s.f4} />
        <rect x="58" y="304" width="244" height="20" rx="3" className={s.f5} />
        <rect x="70" y="246" width="18" height="84" rx="3" className={s.f3} />
        <rect x="272" y="246" width="18" height="84" rx="3" className={s.f3} />
      </Layer>
      <Sparrow x={86} y={246} scale={0.92} order={6} glance={1} />
    </Frame>
  );
}
