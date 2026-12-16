// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { CSSProperties } from "react";
import type { ListeningEmotion } from "@/lib/listening-scene";
import s from "./ActivityListeningPlayer.module.css";

/** Activity + speaker identity supplies a stable visual seed across saved takes. */
function appearanceHash(seed: string) {
  let hash = 2166136261;
  for (const character of seed)
    hash = Math.imul(hash ^ character.charCodeAt(0), 16777619);
  return hash >>> 0;
}
export default function ListeningAvatar({
  seed,
  gender,
  small = false,
  emotion = "neutral",
  speaking = false,
  outfit = "casual",
}: {
  seed: string;
  gender: "female" | "male";
  small?: boolean;
  emotion?: ListeningEmotion;
  speaking?: boolean;
  outfit?: "casual" | "presenter";
}) {
  const hash = appearanceHash(seed);
  const pick = (salt: number, count: number) =>
    ((Math.imul(hash ^ salt, 2246822519) >>> 0) >>> 3) % count;
  const skin = `var(--avatar-skin-${pick(11, 7) + 1})`;
  const hair = `var(--avatar-hair-${pick(29, 7) + 1})`;
  const shape = pick(47, 3);
  const hairStyle =
    gender === "female"
      ? [1, 3, 5, 6, 7, 8][pick(83, 6)]
      : [0, 2, 4][pick(83, 3)];
  const glasses = pick(53, 4) === 0;
  const freckles = pick(71, 4) === 0;
  const beard = gender === "male" && pick(91, 5) === 0;
  const hairPaths = [
    "M27 37c-2-29 43-34 47-5l-4 14-5-19c-10 9-21 7-32 6l-4 14z",
    "M24 43c-5-38 55-42 53 0l-2 24-12-3 5-25c-10 0-17-8-20-16-4 11-11 13-16 15l5 27-13 2z",
    "M25 36c-5-8 0-15 7-16-1-10 12-14 19-9 9-6 21 0 20 8 11 1 13 15 5 21l-7 4-3-17c-10 7-21 5-32 8l-4 12z",
    "M25 39c0-32 51-32 51 0l-1 20-11 4 3-26-4-7-9 8-4-9-17 10 3 24-11-4z",
    "M27 36c0-20 13-26 25-26 18 0 24 12 22 30l-6 7-2-19c-11 5-18-3-24 0l-9 9-3 11z",
    "M26 38c-2-25 12-30 25-30 18 0 26 11 24 30l-7 11-1-19c-14 2-21-9-22-11-3 10-8 14-12 17l-3 13z",
    "M23 40c-3-37 57-38 55 0l1 34-16-3 4-32c-10 0-17-7-20-15-3 10-9 13-15 15l5 32-15 3z",
    "M24 39c-2-34 55-37 53 1l-5 30-11-5 7-27c-11 3-19-5-23-12-4 9-9 11-14 12l7 27-12 5z",
    "M23 40c-4-31 51-40 55-3l-1 30-13-2 4-25c-12 2-21-5-23-15-4 11-11 14-15 15l6 25-12 2z",
  ];
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio={outfit === "presenter" ? "xMidYMax meet" : undefined}
      aria-hidden="true"
      data-speaker-gender={gender}
      data-appearance={hash}
      data-talking={speaking ? "true" : "false"}
      className={`${small ? s.smallAvatar : s.avatar} ${speaking ? s.avatarTalking : ""}`}
      style={
        {
          "--blink-delay": `${pick(101, 6)}s`,
          "--speech-duration": `${430 + pick(127, 6) * 30}ms`,
        } as CSSProperties
      }
    >
      <circle cx="50" cy="50" r="48" fill="currentColor" opacity=".1" />
      {[1, 6, 7, 8].includes(hairStyle) && (
        <path d="M26 40h48v33H26z" style={{ fill: hair }} />
      )}
      {hairStyle === 5 && <circle cx="55" cy="13" r="12" style={{ fill: hair }} />}
      <path
        d="M19 95c1-23 13-34 31-34s30 11 31 34"
        fill="currentColor"
        opacity=".85"
      />
      <path d="M43 58h14v10c-4 5-10 5-14 0z" style={{ fill: skin }} />
      {outfit === "presenter" ? (
        <>
          <path d="m37 65 13 6 13-6-5 30H42z" style={{ fill: "var(--avatar-shirt)" }} />
          <path d="m37 65 9 30H28l-4-12zm26 0 13 18-4 12H54z" style={{ fill: "var(--avatar-suit)" }} />
          <path
            d="m37 65-4 13 9 2-4 5 8 10m17-30 4 13-9 2 4 5-8 10"
            fill="none"
            style={{ stroke: "var(--avatar-lapel)" }}
            strokeWidth="1"
          />
          {gender === "male" && (
            <path d="m47 73 3-2 3 2-2 5 3 17h-8l3-17z" style={{ fill: "var(--avatar-tie)" }} />
          )}
          <circle cx="63" cy="79" r="1.4" style={{ fill: "var(--avatar-pin)" }} />
        </>
      ) : pick(107, 3) === 0 ? (
        <>
          <path d="m37 65 13 9 13-9-5 15-8-6-8 6z" style={{ fill: "var(--avatar-highlight)" }} opacity=".85" />
          <path d="M50 75v20" style={{ stroke: "var(--avatar-highlight)" }} opacity=".35" strokeWidth="2" />
        </>
      ) : pick(107, 3) === 1 ? (
        <path
          d="M24 84h52M22 91h56"
          style={{ stroke: "var(--avatar-highlight)" }}
          opacity=".35"
          strokeWidth="3"
        />
      ) : (
        <path
          d="M37 65q13 15 26 0"
          style={{ stroke: "var(--avatar-highlight)" }}
          opacity=".45"
          strokeWidth="3"
          fill="none"
        />
      )}
      <circle cx="29" cy="43" r="4" style={{ fill: skin }} />
      <circle cx="71" cy="43" r="4" style={{ fill: skin }} />
      <ellipse
        cx="50"
        cy="41"
        rx={shape === 0 ? 22 : 20}
        ry={shape === 2 ? 27 : 25}
        style={{ fill: skin }}
      />
      <path d={hairPaths[hairStyle]} style={{ fill: hair }} />
      <g className={small ? undefined : s.avatarEyes}>
        <circle cx="42" cy="43" r="1.8" style={{ fill: "var(--avatar-eye)" }} />
        <circle cx="58" cy="43" r="1.8" style={{ fill: "var(--avatar-eye)" }} />
      </g>
      <path
        d={
          emotion === "curious"
            ? "M37 35l9-3m8 3h9"
            : emotion === "hesitant" || emotion === "concerned"
              ? "M37 34l9 3m8 0 9-3"
              : "M37 35q5-2 9 0m8 0q5-2 9 0"
        }
        style={{ stroke: hair }}
        strokeWidth="1.4"
        strokeLinecap="round"
        fill="none"
      />
      <path
        d="m50 44-2 6h3"
        style={{ stroke: "var(--avatar-nose)" }}
        strokeWidth="1"
        opacity=".35"
        fill="none"
      />
      {freckles && (
        <g style={{ fill: "var(--avatar-freckle)" }} opacity=".4">
          <circle cx="35" cy="49" r=".8" />
          <circle cx="39" cy="50" r=".7" />
          <circle cx="62" cy="50" r=".7" />
          <circle cx="66" cy="49" r=".8" />
        </g>
      )}
      {beard && (
        <path
          d="M33 49q17 27 34 0l-2 12q-15 17-30 0z"
          style={{ fill: hair }}
          opacity=".7"
        />
      )}
      <path
        className={s.avatarRestMouth}
        d={
          emotion === "hesitant" || emotion === "concerned"
            ? "M44 56q6-4 12 0"
            : "M43 54q7 6 14 0"
        }
        fill="none"
        style={{ stroke: "var(--avatar-lip)" }}
        strokeWidth="2"
        strokeLinecap="round"
      />
      <g className={s.avatarSpeechMouth}>
        <ellipse cx="50" cy="56" rx="5.5" ry="5" style={{ fill: "var(--avatar-mouth)" }} />
        <ellipse cx="50" cy="59" rx="3" ry="1.4" style={{ fill: "var(--avatar-tongue)" }} />
      </g>
      {glasses && (
        <g fill="none" style={{ stroke: hair }} strokeWidth="1.6">
          <rect x="33" y="38" width="15" height="11" rx="4" />
          <rect x="52" y="38" width="15" height="11" rx="4" />
          <path d="M48 42h4m-23-1 4 1m34 0 4-1" />
        </g>
      )}
    </svg>
  );
}
