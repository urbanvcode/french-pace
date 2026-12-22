// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import Tabs from "@/components/ui/Tabs";
import { TranslateIcon, iconSize } from "@/components/ui/icons";
import type { HelpLang } from "@/lib/help-content";

/** FR or EN for the welcome and the tour; the choice is kept for Aide too. */
export function LanguageSwitch({
  lang,
  onChange,
}: {
  lang: HelpLang;
  onChange: (lang: HelpLang) => void;
}) {
  return (
    <Tabs<HelpLang>
      label={lang === "fr" ? "Langue" : "Language"}
      value={lang}
      onChange={onChange}
      items={[
        {
          id: "fr",
          label: "Français",
          icon: <TranslateIcon size={iconSize.sm} />,
        },
        {
          id: "en",
          label: "English",
          icon: <TranslateIcon size={iconSize.sm} />,
        },
      ]}
    />
  );
}
