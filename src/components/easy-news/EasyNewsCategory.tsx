// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import {
  Globe2,
  Landmark,
  Leaf,
  Newspaper,
  Palette,
  Microscope,
  TrendingUp,
  Trophy,
  Users,
  type LucideIcon,
} from "lucide-react";
import type { CSSProperties } from "react";
import { toneColour, type Tone } from "@/lib/tone-appearance";
import s from "./EasyNews.module.css";

const CATEGORY_TONES: Record<string, Tone> = {
  International: "sky",
  Politique: "violet",
  Société: "slate",
  Économie: "sand",
  Environnement: "teal",
  "Sciences & technologie": "indigo",
  Culture: "orchid",
  Sports: "clay",
  "Actualité générale": "slate",
};
export function easyNewsCategoryStyle(category: string): CSSProperties {
  return {
    "--news-category-ink": toneColour(CATEGORY_TONES[category] ?? "slate"),
  } as CSSProperties;
}

const CATEGORY_ICONS: Record<string, LucideIcon> = {
  International: Globe2,
  Politique: Landmark,
  Société: Users,
  Économie: TrendingUp,
  Environnement: Leaf,
  "Sciences & technologie": Microscope,
  Culture: Palette,
  Sports: Trophy,
  "Actualité générale": Newspaper,
};

export function EasyNewsCategory({
  category,
  className = "",
}: {
  category: string;
  className?: string;
}) {
  const Icon = CATEGORY_ICONS[category] || Newspaper;
  return (
    <span
      className={`${s.category} ${className}`.trim()}
      style={easyNewsCategoryStyle(category)}
    >
      <Icon size={13} aria-hidden="true" />
      <span>{category}</span>
    </span>
  );
}

export function EasyNewsCategoryIcon({
  category,
  size = 14,
}: {
  category: string;
  size?: number;
}) {
  const Icon = CATEGORY_ICONS[category] || Newspaper;
  return <Icon size={size} aria-hidden="true" />;
}
