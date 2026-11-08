"use client";

import PageNotice from "@/components/ui/PageNotice";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { HomeIcon, PlannerIcon, RefreshIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";

/** A page that failed to load (12.18): calm, nothing technical, and a clear way on. */
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <PageNotice
      page="error"
      role="alert"
      title="Cette page n’a pas pu s’ouvrir."
      actions={
        <>
          <ControlButton variant="primary" size="comfortable" icon={<RefreshIcon size={iconSize.md} />} onClick={reset}>
            Réessayer
          </ControlButton>
          <ControlLink href="/" size="comfortable" icon={<HomeIcon size={iconSize.md} />}>
            Retour à l’accueil
          </ControlLink>
          <ControlLink href="/schedule" variant="quiet" size="comfortable" icon={<PlannerIcon size={iconSize.md} />}>
            Ouvrir le Planifier
          </ControlLink>
        </>
      }
    >
      <p className={t.body}>Un souci passager l’a empêchée de se charger. Réessayez dans un instant.</p>
      <p className={t.meta}>Vos leçons, vos réponses et vos progrès sont conservés.</p>
    </PageNotice>
  );
}
