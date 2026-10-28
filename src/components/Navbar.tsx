"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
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
  ChevronLeft,
} from "lucide-react";
import { skillColors } from "@/lib/skill-appearance";
import "./Navbar.css";
const navColours: Record<string, string> = {
  "/": "#8487ad",
  "/exams": "#b68b58",
  "/easy-news": "#6b99b2",
  "/tutor": "#9b7eb4",
  "/daily-french": skillColors["daily-french"],
  "/vocabulary": skillColors.vocabulary,
  "/grammar": skillColors.grammar,
  "/text-analysis": "#b28c64",
  "/listening": skillColors.listening,
  "/reading": skillColors.reading,
  "/writing": skillColors.writing,
  "/speaking": skillColors.speaking,
  "/lessons": "#9c89ba",
  "/flashcards": "#c0829c",
  "/schedule": "#739aaf",
  "/settings": "#89919e",
};
const navStyle = (href: string) =>
  ({ "--nav-color": navColours[href] || "#89919e" }) as CSSProperties;
export default function Navbar() {
  const path = usePathname();
  const [darkMode, setDarkMode] = useState(false);
  const [hidden, setHidden] = useState(false);
  const hideButton = useRef<HTMLButtonElement>(null);
  const showButton = useRef<HTMLButtonElement>(null);
  const edgeGesture = useRef<{ x: number; y: number } | null>(null);
  useEffect(() => {
    let saved: string | null = null;
    try {
      saved = localStorage.getItem("frenchprep:sidebar-hidden");
    } catch {}
    setHidden(
      saved === null
        ? window.matchMedia("(max-width: 780px)").matches
        : saved === "true",
    );
  }, []);
  useEffect(() => {
    document.documentElement.dataset.sidebarHidden = String(hidden);
  }, [hidden]);
  function setVisibility(value: boolean) {
    setHidden(value);
    try {
      localStorage.setItem("frenchprep:sidebar-hidden", String(value));
    } catch {}
    requestAnimationFrame(() => {
      (value ? showButton : hideButton).current?.focus();
    });
  }
  useEffect(() => {
    if (window.matchMedia("(max-width: 780px)").matches) setHidden(true);
  }, [path]);
  useEffect(() => {
    // Crossing the breakpoint: close the overlay on small screens and restore
    // the saved desktop preference when the window grows again.
    const media = window.matchMedia("(max-width: 780px)");
    const sync = () => {
      if (media.matches) return setHidden(true);
      let saved: string | null = null;
      try {
        saved = localStorage.getItem("frenchprep:sidebar-hidden");
      } catch {}
      setHidden(saved === "true");
    };
    media.addEventListener("change", sync);
    return () => media.removeEventListener("change", sync);
  }, []);
  useEffect(() => {
    const escape = (event: KeyboardEvent) => {
      if (
        event.key === "Escape" &&
        !hidden &&
        window.matchMedia("(max-width: 780px)").matches
      ) {
        event.preventDefault();
        setVisibility(true);
      }
    };
    document.addEventListener("keydown", escape);
    return () => document.removeEventListener("keydown", escape);
  }, [hidden]);
  const competenceLinks = [
    { href: "/listening", name: "Compréhension orale", icon: Headphones },
    { href: "/reading", name: "Compréhension écrite", icon: BookOpen },
    { href: "/writing", name: "Expression écrite", icon: PenLine },
    { href: "/speaking", name: "Expression orale", icon: Mic },
  ];
  const competenceActive = competenceLinks.some(
    ({ href }) => path === href || path.startsWith(`${href}/`),
  );
  const [competencesOpen, setCompetencesOpen] = useState(competenceActive);

  useEffect(() => {
    if (competenceActive) setCompetencesOpen(true);
  }, [competenceActive]);

  useEffect(() => {
    const syncTheme = () =>
      setDarkMode(document.documentElement.dataset.theme === "dark");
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
      preferences = JSON.parse(
        localStorage.getItem("frenchprep:appearance") || "{}",
      );
    } catch {}
    const accent = ["green", "blue", "violet", "terracotta"].includes(
      String(preferences.accent),
    )
      ? String(preferences.accent)
      : "green";
    localStorage.setItem(
      "frenchprep:appearance",
      JSON.stringify({ ...preferences, theme, accent }),
    );
    document.documentElement.dataset.theme = theme;
    document.documentElement.dataset.themeChoice = theme;
    document.documentElement.dataset.accent = accent;
    document.documentElement.style.colorScheme = theme;
    setDarkMode(enabled);
    window.dispatchEvent(
      new CustomEvent("frenchprep:appearance", { detail: { theme, accent } }),
    );
  }

  return (
    <>
      <button
        ref={showButton}
        type="button"
        className="sidebar-reopen"
        aria-label="Afficher la barre latérale"
        title="Afficher la navigation — cliquez ou glissez vers la droite"
        aria-controls="app-sidebar"
        aria-expanded={!hidden}
        hidden={!hidden}
        onPointerDown={(event) => {
          edgeGesture.current = { x: event.clientX, y: event.clientY };
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerUp={(event) => {
          const start = edgeGesture.current;
          edgeGesture.current = null;
          if (start && event.clientX - start.x > 40 &&
              Math.abs(event.clientY - start.y) < 60) setVisibility(false);
        }}
        onPointerCancel={() => { edgeGesture.current = null; }}
        onClick={() => setVisibility(false)}
      >
        <span className="sidebar-edge-grip" aria-hidden="true"><ChevronRight size={13} /></span>
      </button>
      {!hidden && (
        <button
          type="button"
          className="sidebar-scrim"
          aria-label="Fermer la navigation"
          onClick={() => setVisibility(true)}
        />
      )}
          <button
            ref={hideButton}
            type="button"
            className="sidebar-hide sidebar-edge-close"
            aria-label="Masquer la barre latérale"
            title="Masquer la navigation"
            aria-controls="app-sidebar"
            hidden={hidden}
            aria-expanded={!hidden}
            onClick={() => setVisibility(true)}
          >
            <span className="sidebar-edge-grip" aria-hidden="true"><ChevronLeft size={13} /></span>
          </button>
      <aside
        id="app-sidebar"
        className="sidebar sidebar-modern"
        aria-label="Navigation principale"
        aria-hidden={hidden}
        inert={hidden}
      >
        <div className="sidebar-header">
          <Link href="/" className="brand">
            <span className="brand-icon">
              <BookOpen size={23} />
            </span>
            French<span>Prep</span>
            <i />
          </Link>

        </div>

        <nav aria-label="Parcourir FrenchPrep">
          <div className="nav-label">AUJOURD’HUI</div>
          <Link
            href="/"
            style={navStyle("/")}
            aria-current={path === "/" ? "page" : undefined}
            className={`nav-link ${path === "/" ? "active" : ""}`}
          >
            <LayoutDashboard size={19} />
            <span>Tableau de bord</span>
            <ChevronRight className="nav-arrow" size={14} />
          </Link>
          <Link
            href="/exams"
            style={navStyle("/exams")}
            aria-current={path.startsWith("/exams") ? "page" : undefined}
            className={`nav-link ${path.startsWith("/exams") ? "active" : ""}`}
          >
            <CalendarCheck size={19} />
            <span>Examens et résultats</span>
            <ChevronRight className="nav-arrow" size={14} />
          </Link>

          <div className="nav-label nav-label-section">APPRENDRE</div>
          {[
            { href: "/easy-news", name: "Actualités faciles", icon: Newspaper },
            { href: "/tutor", name: "Tuteur IA", icon: BotMessageSquare },
            {
              href: "/daily-french",
              name: "Daily French",
              icon: MessageCircleMore,
            },
            { href: "/vocabulary", name: "Vocabulaire", icon: Languages },
            { href: "/grammar", name: "Grammaire", icon: SpellCheck },
            {
              href: "/text-analysis",
              name: "Analyse de texte",
              icon: ScanText,
            },
          ].map(({ href, name, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              style={navStyle(href)}
              aria-current={
                path === href || path.startsWith(`${href}/`)
                  ? "page"
                  : undefined
              }
              className={`nav-link ${path === href || path.startsWith(`${href}/`) ? "active" : ""}`}
            >
              <Icon size={19} />
              <span>{name}</span>
              <ChevronRight className="nav-arrow" size={14} />
            </Link>
          ))}

          <button
            type="button"
            className={`nav-link nav-group-toggle ${competenceActive ? "active" : ""}`}
            aria-expanded={competencesOpen}
            onClick={() => setCompetencesOpen((open) => !open)}
          >
            <BookOpen size={19} />
            <span>Compétences</span>
            <ChevronDown
              className={`nav-group-chevron ${competencesOpen ? "open" : ""}`}
              size={15}
            />
          </button>
          <div
            className="nav-competence-reveal"
            data-open={competencesOpen}
            aria-hidden={!competencesOpen}
            inert={!competencesOpen}
          >
            <div className="nav-competence-children" aria-label="Compétences">
              {competenceLinks.map(({ href, name, icon: Icon }) => (
                <Link
                  key={href}
                  href={href}
                  style={navStyle(href)}
                  aria-current={
                    path === href || path.startsWith(`${href}/`)
                      ? "page"
                      : undefined
                  }
                  className={`nav-link nav-child ${path === href || path.startsWith(`${href}/`) ? "active" : ""}`}
                >
                  <Icon size={17} />
                  <span>{name}</span>
                  <ChevronRight className="nav-arrow" size={13} />
                </Link>
              ))}
            </div>
          </div>

          <div className="nav-label nav-label-section">VOTRE ESPACE</div>
          {[
            { href: "/lessons", name: "Mes leçons", icon: Library },
            { href: "/flashcards", name: "Activités & révision", icon: Layers },
            { href: "/schedule", name: "Planifier", icon: CalendarCheck },
          ].map(({ href, name, icon: Icon }) => (
            <Link
              key={href}
              href={href}
              style={navStyle(href)}
              aria-current={
                path === href || path.startsWith(`${href}/`)
                  ? "page"
                  : undefined
              }
              className={`nav-link ${path === href || path.startsWith(`${href}/`) ? "active" : ""}`}
            >
              <Icon size={19} />
              <span>{name}</span>
              <ChevronRight className="nav-arrow" size={14} />
            </Link>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-theme-control">
            <span className="sidebar-theme-label">
              {darkMode ? <Moon size={16} /> : <Sun size={16} />}
              <span>{darkMode ? "Mode sombre" : "Mode clair"}</span>
            </span>
            <label
              className="sidebar-theme-switch"
              title="Basculer le mode clair ou sombre"
            >
              <input
                type="checkbox"
                role="switch"
                aria-label="Mode sombre"
                checked={darkMode}
                onChange={(event) =>
                  toggleDarkMode(event.currentTarget.checked)
                }
              />
              <span className="sidebar-theme-track" aria-hidden="true" />
            </label>
          </div>
          <Link
            href="/settings"
            style={navStyle("/settings")}
            className={`nav-link ${path === "/settings" ? "active" : ""}`}
          >
            <Settings size={18} /> IA et réglages <ArrowUpRight size={15} />
          </Link>
          <div className="local-indicator">
            <span /> Données locales
          </div>
        </div>
      </aside>
    </>
  );
}
