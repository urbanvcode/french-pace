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
import s from "./EasyNews.module.css";

const CATEGORY_COLORS: Record<string, string> = {
  International: "#7489ab",
  Politique: "#9382a9",
  Société: "#7c86a0",
  Économie: "#a58a67",
  Environnement: "#9a8b69",
  "Sciences & technologie": "#728da5",
  Culture: "#ad8196",
  Sports: "#ad886e",
  "Actualité générale": "#8c839f",
};
export function easyNewsCategoryStyle(category: string): CSSProperties {
  return {
    "--news-category-ink": CATEGORY_COLORS[category] || "#8c839f",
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
