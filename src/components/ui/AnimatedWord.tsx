import type { CSSProperties } from "react";

/**
 * A word whose letters rise one after the other when it first appears and, with `lit`, light up in
 * turn, as when it is spoken. Goes inside the heading or label that names the word for assistive
 * technology, as the letters themselves are hidden from it. Under reduced motion it simply stands.
 */
export default function AnimatedWord({ text, lit = false }: { text: string; lit?: boolean }) {
  return (
    <>
      {[...text].map((letter, index) => (
        <span
          key={index}
          aria-hidden="true"
          className="motion-letter"
          style={{ "--motion-order": index } as CSSProperties}
        >
          <span className={lit ? "motion-letter-lit" : undefined}>
            {letter === " " ? " " : letter}
          </span>
        </span>
      ))}
    </>
  );
}
