// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect } from "react";
import PageNotice from "@/components/ui/PageNotice";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import {
  ProblemReportButton,
  recordPageProblem,
} from "@/components/ui/ProblemReport";
import { HomeIcon, RefreshIcon, iconSize } from "@/components/ui/icons";
import t from "@/components/ui/Type.module.css";

/** A page that failed to load (12.18): calm, nothing technical, and a clear way on. */
export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  // Kept in the local problem log, so « Signaler un problème » can include it.
  useEffect(() => {
    recordPageProblem(window.location.pathname, error);
  }, [error]);
  return (
    <PageNotice
      page="error"
      role="alert"
      title="Cette page n’a pas pu s’ouvrir."
      actions={
        <>
          <ControlButton
            variant="primary"
            size="comfortable"
            icon={<RefreshIcon size={iconSize.md} />}
            onClick={reset}
          >
            Réessayer
          </ControlButton>
          <ControlLink
            href="/"
            size="comfortable"
            icon={<HomeIcon size={iconSize.md} />}
          >
            Retour à l’accueil
          </ControlLink>
          <ProblemReportButton size="comfortable" />
        </>
      }
    >
      <p className={t.body}>
        Un souci passager l’a empêchée de se charger. Réessayez dans un instant.
      </p>
      <p className={t.meta}>
        Vos leçons, vos réponses et vos progrès sont conservés. Si cela revient,
        signalez-le : le rapport aide à le corriger.
      </p>
    </PageNotice>
  );
}
