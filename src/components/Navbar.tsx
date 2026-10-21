"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import {
  BookOpen,
  LayoutDashboard,
  Layers,
  PenLine,
  Settings,
  ArrowUpRight,
  Headphones,
  Mic,
  Languages,
  SpellCheck,
  Library,
  ChevronRight,
  BotMessageSquare,
  MessageCircleMore,
  Newspaper,
  CalendarCheck,
  ChevronDown,
  Sun,
  Moon,
  ScanText,
} from "lucide-react";
export default function Navbar() {
  const path = usePathname();
  const [darkMode, setDarkMode] = useState(false);
  const competenceLinks = [
    { href: "/listening", name: "Compréhension orale", icon: Headphones },
    { href: "/reading", name: "Compréhension écrite", icon: BookOpen },
    { href: "/writing", name: "Expression écrite", icon: PenLine },
    { href: "/speaking", name: "Expression orale", icon: Mic },
  ];
  const competenceActive = competenceLinks.some(({ href }) => path === href || path.startsWith(`${href}/`));
  const [competencesOpen, setCompetencesOpen] = useState(competenceActive);

  useEffect(() => {
    if (competenceActive) setCompetencesOpen(true);
  }, [competenceActive]);

  useEffect(() => {
    const syncTheme = () => setDarkMode(document.documentElement.dataset.theme === "dark");
    const media = window.matchMedia("(prefers-color-scheme: dark)");
    syncTheme();
    window.addEventListener("frenchprep:appearance", syncTheme);
    window.addEventListener("storage", syncTheme);
    media.addEventListener("change", syncTheme);
    return () => {
      window.removeEventListener("frenchprep:appearance", syncTheme);
      window.removeEventListener("storage", syncTheme);
      media.removeEventListener("change", syncTheme);
    };
  }, []);

  function toggleDarkMode(enabled: boolean) {
    const theme = enabled ? "dark" : "light";
    let preferences: Record<string, unknown> = {};
    try {
      preferences = JSON.parse(localStorage.getItem("frenchprep:appearance") || "{}");
    } catch {}
    const accent = ["green", "blue", "violet", "terracotta"].includes(String(preferences.accent))
      ? String(preferences.accent)
      : "green";
    localStorage.setItem("frenchprep:appearance", JSON.stringify({ ...preferences, theme, accent }));
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.themeChoice = theme;
    document.documentElement.dataset.accent = accent;
    document.documentElement.style.colorScheme = theme;
    setDarkMode(enabled);
    window.dispatchEvent(new CustomEvent("frenchprep:appearance", { detail: { theme, accent } }));
  }

  return (
    <aside className="sidebar">
      <Link href="/" className="brand">
        <span className="brand-icon">
          <BookOpen size={23} />
        </span>
        French<span>Prep</span>
        <i />
      </Link>
      <nav>
        <div className="nav-label">AUJOURD’HUI</div>
        <Link href="/" className={`nav-link ${path === "/" ? "active" : ""}`}><LayoutDashboard size={19} /><span>Tableau de bord</span><ChevronRight className="nav-arrow" size={14} /></Link>
        <Link href="/exams" className={`nav-link ${path.startsWith("/exams") ? "active" : ""}`}><CalendarCheck size={19} /><span>Examens et résultats</span><ChevronRight className="nav-arrow" size={14} /></Link>

        <div className="nav-label nav-label-section">APPRENDRE</div>
        {[
          { href: "/easy-news", name: "Actualités faciles", icon: Newspaper },
          { href: "/tutor", name: "Tuteur IA", icon: BotMessageSquare },
          { href: "/daily-french", name: "Daily French", icon: MessageCircleMore },
          { href: "/vocabulary", name: "Vocabulaire", icon: Languages },
          { href: "/grammar", name: "Grammaire", icon: SpellCheck },
          { href: "/text-analysis", name: "Analyse de texte", icon: ScanText },
        ].map(({ href, name, icon: Icon }) => (
          <Link key={href} href={href} className={`nav-link ${path === href || path.startsWith(`${href}/`) ? "active" : ""}`}>
            <Icon size={19} /><span>{name}</span><ChevronRight className="nav-arrow" size={14} />
          </Link>
        ))}

        <button type="button" className={`nav-link nav-group-toggle ${competenceActive ? "active" : ""}`} aria-expanded={competencesOpen} onClick={() => setCompetencesOpen((open) => !open)}>
          <BookOpen size={19} /><span>Compétences</span><ChevronDown className={`nav-group-chevron ${competencesOpen ? "open" : ""}`} size={15} />
        </button>
        {competencesOpen && <div className="nav-competence-children" aria-label="Compétences">
          {competenceLinks.map(({ href, name, icon: Icon }) => (
            <Link key={href} href={href} className={`nav-link nav-child ${path === href || path.startsWith(`${href}/`) ? "active" : ""}`}>
              <Icon size={17} /><span>{name}</span><ChevronRight className="nav-arrow" size={13} />
            </Link>
          ))}
        </div>}

        <div className="nav-label nav-label-section">VOTRE ESPACE</div>
        {[
          { href: "/lessons", name: "Mes leçons", icon: Library },
          { href: "/flashcards", name: "Activités & révision", icon: Layers },
          { href: "/schedule", name: "Planifier", icon: CalendarCheck },
        ].map(({ href, name, icon: Icon }) => (
          <Link key={href} href={href} className={`nav-link ${path === href || path.startsWith(`${href}/`) ? "active" : ""}`}>
            <Icon size={19} /><span>{name}</span><ChevronRight className="nav-arrow" size={14} />
          </Link>
        ))}
      </nav>
      <div className="sidebar-bottom">
        <div className="goal-box">
          <span className="eyebrow">UN PETIT PAS, CHAQUE JOUR</span>
          <p>
            Du français réel.
            <br />
            Des progrès durables.
          </p>
          <span className="small muted">A1 à C2 · À votre rythme</span>
        </div>
        <div className="sidebar-theme-control">
          <span className="sidebar-theme-label">
            {darkMode ? <Moon size={16} /> : <Sun size={16} />}
            <span>{darkMode ? "Mode sombre" : "Mode clair"}</span>
          </span>
          <label className="sidebar-theme-switch" title="Basculer le mode clair ou sombre">
            <input
              type="checkbox"
              role="switch"
              aria-label="Mode sombre"
              checked={darkMode}
              onChange={(event) => toggleDarkMode(event.currentTarget.checked)}
            />
            <span className="sidebar-theme-track" aria-hidden="true" />
          </label>
        </div>
        <Link
          href="/settings"
          className={`nav-link ${path === "/settings" ? "active" : ""}`}
        >
          <Settings size={18} /> IA et réglages <ArrowUpRight size={15} />
        </Link>
        <div className="local-indicator">
          <span /> Données locales
        </div>
      </div>
    </aside>
  );
}
