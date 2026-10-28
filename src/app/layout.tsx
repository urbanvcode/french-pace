import type { Metadata } from "next";
import Navbar from "@/components/Navbar";
import AIJobBar from "@/components/AIJobBar";
import WordCardOverlay from "@/components/vocabulary/WordCardOverlay";
import SmartTutor from "@/components/SmartTutor";
import SelectionTutorActions from "@/components/SelectionTutorActions";
import GlobalAudioControl from "@/components/GlobalAudioControl";
import LessonCreator from "@/components/lesson-creator/LessonCreator";
import AppPreferences from "@/components/AppPreferences";
import DevIndicatorToggle from "@/components/DevIndicatorToggle";
import SpotlightSearch from "@/components/search/SpotlightSearch";
import appPackage from "../../package.json";
import "./globals.css";
import "./flashcards/revision.css";
export const metadata: Metadata = {
  title: "FrenchPrep · Votre français avance",
  description:
    "Learn French with authentic media, thoughtful practice, and spaced repetition. A1–C2. TCF and TEF Canada.",
};
export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="fr">
      <body>
        <AppPreferences />
        <DevIndicatorToggle />
        <Navbar />
        <AIJobBar />
        <WordCardOverlay />
        <SmartTutor />
        <SelectionTutorActions />
        <GlobalAudioControl />
        <LessonCreator />
        <main className="main">
          <header className="topbar">
            <span>Apprendre avec intention.</span>
            <SpotlightSearch />
            <span className="row small">
              <span className="flag">FR</span> Français · A1–C2
            </span>
          </header>
          <div className="page">{children}</div>
          <footer className="footer">
            <span>
              FrenchPrep · Entraînement indépendant au TCF et au TEF Canada. Les
              estimations ne sont pas des résultats officiels.
            </span>
            <span
              className="footer-version"
              aria-label={`Version ${appPackage.version.replace("+", ".")}`}
            >
              v{appPackage.version.replace("+", ".")}
            </span>
          </footer>
        </main>
      </body>
    </html>
  );
}
