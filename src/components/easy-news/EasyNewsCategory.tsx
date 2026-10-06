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

const CATEGORY_SLUGS: Record<string, string> = {
  International: "international",
  Politique: "politique",
  Société: "societe",
  Économie: "economie",
  Environnement: "environnement",
  "Sciences & technologie": "sciences",
  Culture: "culture",
  Sports: "sports",
  "Actualité générale": "general",
};

export function easyNewsCategoryClass(category: string) {
  return `easy-news-category--${CATEGORY_SLUGS[category] || "general"}`;
}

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
      className={`easy-news-category ${easyNewsCategoryClass(category)} ${className}`.trim()}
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
