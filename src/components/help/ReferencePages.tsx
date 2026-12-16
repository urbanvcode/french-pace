// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import SectionHeading from "@/components/ui/SectionHeading";
import Surface from "@/components/ui/Surface";
import {
  CommandIcon,
  DisclosureIcon,
  HelpIcon,
  InfoIcon,
  RescueIcon,
  iconSize,
} from "@/components/ui/icons";
import {
  glossary,
  shortcuts,
  topics,
  troubleshooting,
} from "@/lib/help-reference";
import HelpFrame, { useOpenFromHash } from "./HelpFrame";
import s from "./HelpPages.module.css";

/** Every question, grouped by topic; a link to #id opens its answer. */
export function QuestionsPage() {
  useOpenFromHash();
  return (
    <HelpFrame
      title={{ fr: "Questions fréquentes", en: "Common questions" }}
      lead={{
        fr: "Les réponses courtes, rangées par sujet. Touchez une question pour l'ouvrir.",
        en: "Short answers, sorted by topic. Touch a question to open it.",
      }}
      icon={HelpIcon}
      tone="flag-1"
    >
      {(_lang, x) => (
        <>
          <nav
            className={s.jump}
            aria-label={x({ fr: "Sujets", en: "Topics" })}
          >
            {topics.map((topic) => (
              <a
                key={topic.id}
                href={`#topic-${topic.id}`}
                className={s.jumpLink}
              >
                {x(topic.name)}
              </a>
            ))}
          </nav>
          {topics.map((topic) => (
            <section
              key={topic.id}
              id={`topic-${topic.id}`}
              className={s.block}
              aria-labelledby={`h-${topic.id}`}
            >
              <SectionHeading icon={HelpIcon} tone="flag-1">
                <span id={`h-${topic.id}`}>{x(topic.name)}</span>
              </SectionHeading>
              <Surface material="panel" padding="none" className={s.questions}>
                {topic.questions.map((question) => (
                  <details
                    key={question.id}
                    id={question.id}
                    className={s.question}
                  >
                    <summary className={s.questionHead}>
                      <span>{x(question.q)}</span>
                      <DisclosureIcon
                        size={iconSize.sm}
                        className={s.questionChevron}
                        aria-hidden="true"
                      />
                    </summary>
                    <p className={s.answer}>{x(question.a)}</p>
                  </details>
                ))}
              </Surface>
            </section>
          ))}
        </>
      )}
    </HelpFrame>
  );
}

/** Symptom → what to do, one card per problem. */
export function TroubleshootingPage() {
  useOpenFromHash();
  return (
    <HelpFrame
      title={{ fr: "Dépannage", en: "Troubleshooting" }}
      lead={{
        fr: "Quelque chose ne marche pas ? Trouvez le symptôme et suivez les étapes dans l'ordre.",
        en: "Something isn't working? Find the symptom and follow the steps in order.",
      }}
      icon={RescueIcon}
      tone="flag-3"
    >
      {(_lang, x) => (
        <>
          <Surface material="panel" padding="none" className={s.questions}>
            {troubleshooting.map((fix) => (
              <details key={fix.id} id={fix.id} className={s.question}>
                <summary className={s.questionHead}>
                  <span>{x(fix.symptom)}</span>
                  <DisclosureIcon
                    size={iconSize.sm}
                    className={s.questionChevron}
                    aria-hidden="true"
                  />
                </summary>
                <ol className={`${s.stepList} ${s.inset}`}>
                  {fix.steps.map((step, i) => (
                    <li key={i} className={s.stepItem}>
                      <span className={s.stepNumber} aria-hidden="true">
                        {i + 1}
                      </span>
                      <span className={s.body}>{x(step)}</span>
                    </li>
                  ))}
                </ol>
              </details>
            ))}
          </Surface>
          <p className={s.note}>
            {x({
              fr: "Toujours bloqué ? « Report a problem » dans Profil prépare un rapport GitHub, sans vos clés ni vos textes.",
              en: "Still stuck? « Report a problem » in Profil prepares a GitHub report, without your keys or texts.",
            })}
          </p>
        </>
      )}
    </HelpFrame>
  );
}

/** The words the app uses, and the keys that do things. */
export function GlossaryPage() {
  return (
    <HelpFrame
      title={{ fr: "Glossaire et raccourcis", en: "Glossary and shortcuts" }}
      lead={{
        fr: "Les mots de l'application et des examens, et les touches utiles au clavier.",
        en: "The app's and the exams' words, and the useful keyboard keys.",
      }}
      icon={InfoIcon}
      tone="flag-1"
    >
      {(_lang, x) => (
        <>
          <section className={s.block} aria-labelledby="h-glossary">
            <SectionHeading icon={InfoIcon} tone="flag-1">
              <span id="h-glossary">
                {x({ fr: "Glossaire", en: "Glossary" })}
              </span>
            </SectionHeading>
            <Surface material="panel" className={s.card}>
              <dl className={s.terms}>
                {glossary.map((term) => (
                  <div key={term.term} className={s.term}>
                    <dt className={s.termName}>{term.term}</dt>
                    <dd className={s.body}>{x(term.def)}</dd>
                  </div>
                ))}
              </dl>
            </Surface>
          </section>
          <section className={s.block} aria-labelledby="h-shortcuts">
            <SectionHeading icon={CommandIcon} tone="flag-3">
              <span id="h-shortcuts">
                {x({ fr: "Raccourcis clavier", en: "Keyboard shortcuts" })}
              </span>
            </SectionHeading>
            <Surface material="panel" className={s.card}>
              <dl className={s.terms}>
                {shortcuts.map((shortcut) => (
                  <div key={shortcut.keys} className={s.term}>
                    <dt>
                      <kbd className={s.kbd}>{shortcut.keys}</kbd>
                    </dt>
                    <dd className={s.body}>{x(shortcut.what)}</dd>
                  </div>
                ))}
              </dl>
            </Surface>
          </section>
        </>
      )}
    </HelpFrame>
  );
}
