/**
 * Development only (the /design layout answers 404 in production): a page that fails while it
 * renders, so the app's error page can be seen and tested (12.18).
 */
export default function Problem() {
  throw new Error("Échec volontaire pour voir la page d’erreur.");
}
