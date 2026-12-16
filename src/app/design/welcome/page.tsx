// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import { TourIcon, iconSize } from "@/components/ui/icons";
import { Welcome } from "@/components/onboarding/Onboarding";
import type { HelpLang } from "@/lib/help-content";

/** Sample of the longer welcome: a scene on each step, « Vos études », a plan, a name and step dots. */
export default function WelcomeSample() {
  const [open, setOpen] = useState(false);
  useEffect(() => setOpen(true), []);
  const [lang, setLang] = useState<HelpLang>("fr");
  return (
    <main style={{ padding: "var(--space-6)" }}>
      <ControlButton variant="primary" icon={<TourIcon size={iconSize.md} />} onClick={() => setOpen(true)}>
        Ouvrir l’accueil
      </ControlButton>
      <Welcome next open={open} lang={lang} setLang={setLang} onClose={() => setOpen(false)} onTour={() => setOpen(false)} />
    </main>
  );
}
