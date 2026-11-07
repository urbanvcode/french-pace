"use client";
import { useMemo, useState } from "react";
import { BookOpenText, Eye, EyeOff, FileText, Mail, NotebookPen } from "lucide-react";
import { storyDocuments, type StoryDocument } from "@/lib/story-documents";
import TooltipButton from "@/components/ui/TooltipButton";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import { readingParagraphs } from "@/lib/reading-paragraphs";
import s from "./StoryPassage.module.css";

/** "un bail" is highlighted wherever the story says "bail". */
const bareWord = (word: string) =>
  word.replace(/^(?:un|une|des|le|la|les|l’|l'|se|s’|s')\s*/iu, "").trim();

/** The short story a vocabulary practice is built on, read before answering. */
export default function StoryPassage({
  story,
  words = [],
}: {
  story: { title?: string; text: string; documents?: StoryDocument[] };
  words?: string[];
}) {
  const [hidden, setHidden] = useState(false);
  const paragraphs = useMemo(() => readingParagraphs(story.text), [story.text]);
  const documents = useMemo(() => storyDocuments(story), [story]);
  const highlights = useMemo(() => words.map(bareWord).filter((word) => word.length > 2), [words]);
  const minutes = Math.max(1, Math.round(story.text.split(/\s+/u).length / 160));
  return (
    <section className={s.story} aria-label="Le récit">
      <header className={s.header}>
        <span className={s.badge} aria-hidden="true">
          <BookOpenText size={20} />
        </span>
        <div className={s.heading}>
          <span className={s.eyebrow}>Le récit · lisez avant de répondre</span>
          <h3>
            <InteractiveText text={story.title || "Le récit"} contextText={story.text} />
          </h3>
          <span className={s.meta}>{minutes} min de lecture</span>
        </div>
        <div className={s.actions}>
          <PracticeAudioButton
            text={story.text}
            label="Écouter le récit"
            showText
            accessibleLabel="Écouter le récit"
            buttonClassName={s.iconButton}
          />
          <TooltipButton
            type="button"
            className={s.iconButton}
            tooltip={hidden ? "Afficher le récit" : "Masquer le récit"}
            aria-label={hidden ? "Afficher le récit" : "Masquer le récit"}
            aria-expanded={!hidden}
            onClick={() => setHidden((value) => !value)}
          >
            {hidden ? <Eye size={18} /> : <EyeOff size={18} />}
          </TooltipButton>
        </div>
      </header>
      {hidden ? (
        <p className={s.hidden}>Récit masqué : répondez de mémoire.</p>
      ) : documents.length ? (
        // Notes, a message, a notice: each in its own box, a message as a message.
        <div className={s.documents}>
          {documents.map((document, index) => {
            const Icon = document.kind === "message" ? Mail : document.kind === "note" ? NotebookPen : FileText;
            return (
              <article
                key={index}
                className={`${s.document} ${document.kind === "message" ? s.message : ""}`}
                aria-label={document.title || (document.kind === "message" ? "Message" : "Document")}
              >
                <header className={s.documentHeader}>
                  <Icon size={16} aria-hidden="true" />
                  <span>
                    <InteractiveText
                      text={document.title || (document.kind === "message" ? "Message" : "Document")}
                      contextText={document.text}
                    />
                  </span>
                </header>
                {document.kind === "message" && (document.from || document.to) && (
                  <div className={s.messageMeta}>
                    {document.from && (
                      <span>
                        <small>De</small> {document.from}
                      </span>
                    )}
                    {document.to && (
                      <span>
                        <small>À</small> {document.to}
                      </span>
                    )}
                  </div>
                )}
                <div className={s.body}>
                  {readingParagraphs(document.text).map((paragraph, i) => (
                    <p key={i}>
                      <InteractiveText text={paragraph} highlightPhrases={highlights} />
                    </p>
                  ))}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className={s.body}>
          {paragraphs.map((paragraph, i) => (
            <p key={i}>
              <InteractiveText text={paragraph} highlightPhrases={highlights} />
            </p>
          ))}
        </div>
      )}
      {!hidden && words.length > 0 && (
        <footer className={s.words} aria-label="Mots du jour dans le récit">
          <span>Mots du jour</span>
          {words.map((word) => (
            <InteractiveText
              key={word}
              text={word}
              targetWord={word}
              highlightPhrases={[word]}
              contextText={story.text}
              className={s.word}
            />
          ))}
        </footer>
      )}
    </section>
  );
}
