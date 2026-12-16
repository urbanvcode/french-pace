// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import PageNotice from "@/components/ui/PageNotice";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import { HomeIcon, PlannerIcon, RefreshIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";

/** The grammar path failed to open: the app's error page, with its own words (12.18). */
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <PageNotice
      page="error"
      role="alert"
      title="Ce parcours n’a pas pu s’ouvrir."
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
      <p className={t.body}>Vos leçons et vos réponses sont conservées.</p>
    </PageNotice>
  );
}
