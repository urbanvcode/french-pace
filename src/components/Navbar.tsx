"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useRef, useState, type CSSProperties } from "react";
import {
  BookOpen,
  LayoutDashboard,
  Layers,
  ArrowUpRight,
  Library,
  ChevronRight,
  MessageCircleMore,
  Newspaper,
  CalendarCheck,
  ChevronDown,
  Sun,
  Moon,
  ScanText,
  ChevronLeft,
} from "lucide-react";
import Brand from "@/components/ui/Brand";
import { SettingsIcon, TutorNavIcon } from "@/components/ui/icons";
import { skillIcons } from "@/components/ui/skill-icons";
import { skillColors } from "@/lib/skill-appearance";
import "./Navbar.css";
const navColours: Record<string, string> = {
  "/daily-french": skillColors["daily-french"],
  "/vocabulary": skillColors.vocabulary,
  "/grammar": skillColors.grammar,
  "/listening": skillColors.listening,
  "/reading": skillColors.reading,
  "/writing": skillColors.writing,
  "/speaking": skillColors.speaking,
};
const navStyle = (href: string) =>
  ({ "--nav-color": navColours[href] || "var(--nav-muted)" }) as CSSProperties;
export default function Navbar() {
  const path = usePathname();
  const [darkMode, setDarkMode] = useState(false);
  const [hidden, setHidden] = useState(false);
  // False until the saved sidebar state is read, so the logo reveal waits for a sidebar that is
  // really on screen instead of starting while a phone is about to close it.
  const [placed, setPlaced] = useState(false);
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
    setPlaced(true);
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
    { href: "/listening", name: "Compréhension orale", icon: skillIcons.listening },
    { href: "/reading", name: "Compréhension écrite", icon: skillIcons.reading },
    { href: "/writing", name: "Expression écrite", icon: skillIcons.writing },
    { href: "/speaking", name: "Expression orale", icon: skillIcons.speaking },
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
          if (
            start &&
            event.clientX - start.x > 40 &&
            Math.abs(event.clientY - start.y) < 60
          )
            setVisibility(false);
        }}
        onPointerCancel={() => {
          edgeGesture.current = null;
        }}
        onClick={() => setVisibility(false)}
      >
        <span className="sidebar-edge-grip" aria-hidden="true">
          <ChevronRight size={13} />
        </span>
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
        aria-expanded={!hidden}
        hidden={hidden}
        onClick={() => setVisibility(true)}
      >
        <span className="sidebar-edge-grip" aria-hidden="true">
          <ChevronLeft size={13} />
        </span>
      </button>
      <aside
        id="app-sidebar"
        className="sidebar sidebar-modern sidebar-glass material-frost"
        aria-label="Navigation principale"
        aria-hidden={hidden}
        inert={hidden}
      >
        <div className="sidebar-header">
          <Link href="/" className="brand" aria-label="FrenchPrep, accueil">
            <Brand variant="logo" size="md" reveal active={placed && !hidden} />
          </Link>
        </div>
        <p className="sidebar-caption">Votre atelier de français</p>

        <nav aria-label="Parcourir FrenchPrep">
          <section
            className="nav-section nav-overview"
            aria-label="Aujourd’hui"
          >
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
          </section>

          <section className="nav-section" aria-label="Apprendre">
            <div className="nav-label">APPRENDRE</div>
            <div className="nav-learning-links">
              {[
                {
                  href: "/easy-news",
                  name: "Actualités faciles",
                  icon: Newspaper,
                },
                { href: "/tutor", name: "Tuteur IA", icon: TutorNavIcon },
                {
                  href: "/daily-french",
                  name: "Daily French",
                  icon: MessageCircleMore,
                },
                { href: "/vocabulary", name: "Vocabulaire", icon: skillIcons.vocabulary },
                { href: "/grammar", name: "Grammaire", icon: skillIcons.grammar },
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
            </div>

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
          </section>

          <section
            className="nav-section nav-personal"
            aria-label="Votre espace"
          >
            <div className="nav-label">VOTRE ESPACE</div>
            <div className="nav-personal-links">
              {[
                { href: "/lessons", name: "Mes leçons", icon: Library },
                {
                  href: "/flashcards",
                  name: "Activités & révision",
                  icon: Layers,
                },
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
            </div>
          </section>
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
            <SettingsIcon size={18} /> IA et réglages <ArrowUpRight size={15} />
          </Link>
          <div className="local-indicator">
            <span /> Données locales
          </div>
        </div>
      </aside>
    </>
  );
}
