// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { ControlLink } from "@/components/ui/ControlButton";
import Surface from "@/components/ui/Surface";
import t from "@/components/ui/Type.module.css";
import { PrivacyIcon, TermsIcon, iconSize } from "@/components/ui/icons";
import { privacy, terms, type LegalDoc } from "@/lib/legal-content";
import HelpFrame from "./HelpFrame";
import s from "./LegalPage.module.css";

/**
 * Conditions d'utilisation or Confidentialité, in Aide's frame, French or English: one sheet read
 * like a document, numbered sections, the contents beside it on wide screens.
 */
export default function LegalPage({
  doc,
}: {
  doc: "conditions" | "confidentialite";
}) {
  const page: LegalDoc = doc === "conditions" ? terms : privacy;
  const other = doc === "conditions" ? privacy : terms;
  const Icon = doc === "conditions" ? TermsIcon : PrivacyIcon;
  const OtherIcon = doc === "conditions" ? PrivacyIcon : TermsIcon;
  return (
    <HelpFrame title={page.title} lead={page.lead} icon={Icon} tone="flag-1">
      {(lang, x) => (
        <div className={s.layout}>
          <nav className={s.contents} aria-labelledby="legal-contents">
            <p id="legal-contents" className={t.label}>
              {lang === "fr" ? "Sommaire" : "Contents"}
            </p>
            <ol className={s.contentsList}>
              {page.sections.map((section, i) => (
                <li key={section.id}>
                  <a href={`#${section.id}`} className={s.contentsLink}>
                    <span className={s.number}>{i + 1}.</span>
                    <span>{x(section.title)}</span>
                  </a>
                </li>
              ))}
            </ol>
          </nav>
          <div className={s.main}>
            <Surface
              as="article"
              material="panel"
              padding="roomy"
              className={s.sheet}
            >
              <p className={`${t.meta} ${s.updated}`} data-legal-updated>
                {x(page.updated)}
              </p>
              {page.sections.map((section, i) => (
                <section
                  key={section.id}
                  id={section.id}
                  className={s.section}
                  aria-labelledby={`h-${section.id}`}
                >
                  <h2
                    id={`h-${section.id}`}
                    className={`${t.panelTitle} ${s.heading}`}
                  >
                    <span className={s.number}>{i + 1}.</span>
                    <span>{x(section.title)}</span>
                  </h2>
                  {section.body.map((paragraph) => (
                    <p key={paragraph.en} className={`${t.body} ${s.text}`}>
                      {x(paragraph)}
                    </p>
                  ))}
                  {section.list?.length ? (
                    <ul className={s.list}>
                      {section.list.map((item) => (
                        <li key={item.en} className={`${t.body} ${s.text}`}>
                          {x(item)}
                        </li>
                      ))}
                    </ul>
                  ) : null}
                </section>
              ))}
            </Surface>
            <ControlLink
              href={`/${other.slug}`}
              variant="quiet"
              icon={<OtherIcon size={iconSize.md} />}
              className={s.other}
              data-legal-other
            >
              {x(other.title)}
            </ControlLink>
          </div>
        </div>
      )}
    </HelpFrame>
  );
}
