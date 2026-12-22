// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ReactNode } from "react";
import { iconSize } from "@/components/ui/icons";
import s from "./SoundIcon.module.css";

export type SoundShape = "play" | "pause" | "stop" | "back" | "forward" | "mic";
const SHAPES: Record<SoundShape, ReactNode> = {
  play: <path d="M6.500 5.700c0-2 2.100-3.200 3.800-2.200l9.600 6.200c1.600 1 1.600 3.400 0 4.400l-9.600 6.300c-1.700 1-3.800-.1-3.800-2.100Z" />,
  pause: (
    <>
      <rect x={4.8} y={3.500} width={5.200} height={17} rx={2.600} />
      <rect x={14} y={3.500} width={5.200} height={17} rx={2.600} />
    </>
  ),
  stop: <rect x={4.500} y={4.500} width={15} height={15} rx={4.500} />,
  back: (
    <>
      <path d="M11.600 7.200v9.600c0 1.500-1.700 2.300-2.900 1.400l-6-4.700c-1-.8-1-2.200 0-3l6-4.700c1.200-.9 2.900-.1 2.900 1.400Z" />
      <path d="M22 7.200v9.600c0 1.500-1.700 2.300-2.900 1.400l-6-4.700c-1-.8-1-2.200 0-3l6-4.700c1.200-.9 2.900-.1 2.900 1.400Z" />
    </>
  ),
  forward: (
    <>
      <path d="M12.400 7.200v9.600c0 1.500 1.700 2.300 2.900 1.400l6-4.700c1-.8 1-2.200 0-3l-6-4.700c-1.200-.9-2.900-.1-2.900 1.400Z" />
      <path d="M2 7.200v9.600c0 1.500 1.700 2.300 2.900 1.400l6-4.700c1-.8 1-2.200 0-3l-6-4.700C3.700 4.900 2 5.700 2 7.200Z" />
    </>
  ),
  mic: (
    <>
      <rect x={8} y={2} width={8} height={13} rx={4} />
      <path d="M4.800 10.300a1.200 1.200 0 0 1 2.400 0v.7a4.800 4.800 0 0 0 9.600 0v-.7a1.200 1.200 0 0 1 2.400 0v.7a7.200 7.200 0 0 1-6 7.100v2.700a1.200 1.200 0 0 1-2.400 0v-2.700a7.200 7.200 0 0 1-6-7.100Z" />
    </>
  ),
};

/** The sound's own set, all drawn the same way: soft, solid shapes with round corners. */
export function SoundIcon({ shape, size = iconSize.md }: { shape: SoundShape; size?: number }) {
  return (
    <svg key={shape} className={s.icon} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
      {SHAPES[shape]}
    </svg>
  );
}
