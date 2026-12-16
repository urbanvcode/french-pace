// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import PageNotice from "@/components/ui/PageNotice";
import { ControlLink } from "@/components/ui/ControlButton";
import { HomeIcon, LibraryIcon, PlannerIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";

/** Any address the app doesn't know, and a lesson that no longer exists (12.18). */
export default function NotFound() {
  return (
    <PageNotice
      page="not-found"
      title="Cette page est introuvable."
      actions={
        <>
          <ControlLink href="/" variant="primary" size="comfortable" icon={<HomeIcon size={iconSize.md} />}>
            Retour à l’accueil
          </ControlLink>
          <ControlLink href="/schedule" size="comfortable" icon={<PlannerIcon size={iconSize.md} />}>
            Ouvrir le Planifier
          </ControlLink>
          <ControlLink href="/lessons" variant="quiet" size="comfortable" icon={<LibraryIcon size={iconSize.md} />}>
            Mes leçons
          </ControlLink>
        </>
      }
    >
      <p className={t.body}>Le lien est peut-être incomplet, ou cette leçon a été retirée.</p>
      <p className={t.meta}>Vos leçons, vos mots et vos progrès sont toujours là.</p>
    </PageNotice>
  );
}
