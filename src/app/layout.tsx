// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { PAGE_GLASS_SCRIPT } from "@/lib/frost";
import { MENU_LAYOUT_SCRIPT } from "@/lib/menu-layout";
import type { Metadata } from "next";
import Brand from "@/components/ui/Brand";
import { BRAND_REVEAL_SCRIPT } from "@/components/ui/brand-session";
import { STORAGE_FALLBACK_SCRIPT } from "@/lib/storage-fallback";
import { THEME_BOOT_SCRIPT } from "@/lib/theme-boot";
import DaysKeeper from "@/components/schedule/DaysKeeper";
import Navbar from "@/components/Navbar";
import WordCardOverlay from "@/components/vocabulary/WordCardOverlay";
import Row from "@/components/shelf/Row";
import ShelfProvider from "@/components/shelf/ShelfProvider";
import SelectionToolbar from "@/components/SelectionToolbar";
import TutorDock from "@/components/tutor/TutorDock";
import { TutorProvider } from "@/components/tutor/TutorProvider";
import ActivityCreator from "@/components/create/ActivityCreator";
import LessonCreator from "@/components/lesson-creator/LessonCreator";
import AppPreferences from "@/components/AppPreferences";
import DevIndicatorToggle from "@/components/DevIndicatorToggle";
import SpotlightSearch from "@/components/search/SpotlightSearch";
import DailyWelcome from "@/components/game/DailyWelcome";
import StreakWatcher from "@/components/game/StreakWatcher";
import WonWatcher from "@/components/game/WonWatcher";
import TuckedPills from "@/components/ui/TuckedPills";
import { Suspense } from "react";
import appPackage from "../../package.json";
import ProblemReportHost from "@/components/ui/ProblemReport";
import Onboarding from "@/components/onboarding/Onboarding";
import ScreenHelp from "@/components/help/ScreenHelp";
import Link from "next/link";
import chrome from "@/components/ShellChrome.module.css";
import roles from "@/components/ui/Type.module.css";
import "@/styles/tokens.css";
import "@/styles/kept-colours.css";
import "@/styles/materials.css";
import "@/styles/scrollbars.css";
import "@/styles/motion.css";
import "./globals.css";
import { SUPPORT_URL } from "@/lib/support";
import "./flashcards/revision.css";

/**
 * Official builds come only from the release workflow in urbanvcode's own repository, which sets
 * NEXT_PUBLIC_FRENCHPREP_OFFICIAL at build time. A source checkout or a changed copy says so.
 */
const BUILD_KIND =
  process.env.NEXT_PUBLIC_FRENCHPREP_OFFICIAL === "1"
    ? { id: "official", label: "officielle", title: "Version officielle de FrenchPace, publiée par urbanvcode sur GitHub." }
    : {
        id: "unofficial",
        label: "non officielle",
        title: "Copie construite depuis le code source ou modifiée : ce n'est pas une version publiée par urbanvcode.",
      };

export const metadata: Metadata = {
  title: "FrenchPace · Votre français avance",
  applicationName: "FrenchPace",
  // The brand files and the web manifest are in public/brand. The SVG tab icon follows the
  // browser's own light or dark setting; the PNGs are for browsers that don't take SVG icons
  // and for phone home screens.
  manifest: "/brand/manifest.webmanifest",
  icons: {
    icon: [
      { url: "/brand/favicon.svg", type: "image/svg+xml" },
      { url: "/brand/favicon-32.png", type: "image/png", sizes: "32x32" },
    ],
    apple: [{ url: "/brand/app-icon-light-180.png", sizes: "180x180" }],
  },
  appleWebApp: { title: "FrenchPace" },
  description:
    "Learn French with authentic media, thoughtful practice, and spaced repetition. A1–C2. TCF and TEF Canada.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    // The two scripts below set the theme and data-brand-reveal on <html> before the first paint.
    <html lang="fr" suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: STORAGE_FALLBACK_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: THEME_BOOT_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: BRAND_REVEAL_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: PAGE_GLASS_SCRIPT }} />
        <script dangerouslySetInnerHTML={{ __html: MENU_LAYOUT_SCRIPT }} />
      </head>
      <body>
        <TutorProvider>
        <ShelfProvider>
        <AppPreferences />
        <DevIndicatorToggle />
        <Navbar />
        <DaysKeeper />
        <Row />
        <WordCardOverlay />
        <TutorDock />
        <SelectionToolbar />
        <LessonCreator />
        <ActivityCreator />
        <main className="main">
          <header className={`topbar ${chrome.topbar}`}>
            <div className={chrome.identity}>
              <span>
                L’atelier<span aria-hidden="true">.</span>
              </span>
              <small>Français, à votre rythme.</small>
            </div>
            <SpotlightSearch />
            <span className={chrome.tools}>
              <ScreenHelp className={chrome.help} />
              <span className={chrome.language}>
                <span>FR</span> A1–C2
              </span>
            </span>
          </header>
          <div className="page">{children}</div>
          <DailyWelcome />
          <StreakWatcher />
          <WonWatcher />
          <Suspense fallback={null}><TuckedPills /></Suspense>
          <ProblemReportHost />
          <Onboarding />
          <footer className={`footer ${chrome.footer}`} data-footer>
            <div className={chrome.signature}>
              <Brand variant="logo" size="sm" />
              <span className={roles.meta}>Un peu de français, chaque jour.</span>
            </div>
            <nav className={chrome.links} aria-label="Liens du pied de page">
              <Link href="/schedule" className={roles.meta}>Planifier</Link>
              <Link href="/progress" className={roles.meta}>Mes progrès</Link>
              <Link href="/settings" className={roles.meta}>Réglages</Link>
              <Link href="/conditions" className={roles.meta}>Conditions d’utilisation</Link>
              <Link href="/confidentialite" className={roles.meta}>Confidentialité</Link>
              <a href={SUPPORT_URL} target="_blank" rel="noreferrer" className={roles.meta} data-support-link>
                Buy me a coffee
              </a>
            </nav>
            <span
              className={`footer-version ${roles.meta} ${chrome.version}`}
              aria-label={`Version ${appPackage.version.replace("+", ".")}, ${BUILD_KIND.label}`}
              title={BUILD_KIND.title}
              data-build={BUILD_KIND.id}
            >
              Version {appPackage.version.replace("+", ".")} · {BUILD_KIND.label}
            </span>
          </footer>
        </main>
        </ShelfProvider>
        </TutorProvider>
      </body>
    </html>
  );
}
