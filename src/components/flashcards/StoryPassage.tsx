"use client";
import { useMemo, useState } from "react";
import { BookOpenText, Eye, EyeOff } from "lucide-react";
import TooltipButton from "@/components/ui/TooltipButton";
import PracticeAudioButton from "@/components/PracticeAudioButton";
import InteractiveText from "@/components/vocabulary/InteractiveText";
import s from "./StoryPassage.module.css";

/** "un bail" is highlighted wherever the story says "bail". */
const bareWord = (word: string) =>
  word.replace(/^(?:un|une|des|le|la|les|l’|l'|se|s’|s')\s*/iu, "").trim();

/** Keep a number with its unit ("8 h", "690 euros") on one line. */
const keepUnits = (text: string) =>
  text.replace(/(\d)\s+(h|min|euros?|€|mètres?|m|km|ans?)(?=[\s.,;:!?)]|$)/gu, "$1 $2");

/** Split one long paragraph into short reading paragraphs of two sentences. */
function readingParagraphs(raw: string) {
  const text = keepUnits(raw);
  const authored = text.split(/\n+/u).map((part) => part.trim()).filter(Boolean);
  if (authored.length > 1) return authored;
  const sentences = text.match(/[^.!?…]+[.!?…]+(?:\s+|$)|[^.!?…]+$/gu) || [text];
  const paragraphs: string[] = [];
  for (let i = 0; i < sentences.length; i += 2)
    paragraphs.push(sentences.slice(i, i + 2).join("").trim());
  return paragraphs;
}

/** The short story a vocabulary practice is built on, read before answering. */
export default function StoryPassage({
  story,
  words = [],
}: {
  story: { title?: string; text: string };
  words?: string[];
}) {
  const [hidden, setHidden] = useState(false);
  const paragraphs = useMemo(() => readingParagraphs(story.text), [story.text]);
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
          <h3>{story.title || "Le récit"}</h3>
          <span className={s.meta}>{minutes} min de lecture</span>
        </div>
        <div className={s.actions}>
          <PracticeAudioButton
            text={story.text}
            label="Écouter le récit"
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
            <span key={word} className={s.word} lang="fr">
              {word}
            </span>
          ))}
        </footer>
      )}
    </section>
  );
}
