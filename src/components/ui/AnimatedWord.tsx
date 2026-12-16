// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { Fragment, type CSSProperties } from "react";

/**
 * A word whose letters rise one after the other when it first appears and, with `lit`, light up in
 * turn, as when it is spoken. Goes inside the heading or label that names the word for assistive
 * technology, as the letters themselves are hidden from it. Under reduced motion it simply stands.
 *
 * `rise={false}` skips the arrival, for a word shown many times at once (a list of word tiles), so
 * only the spoken moment moves. A phrase still wraps between its words.
 */
export default function AnimatedWord({
  text,
  lit = false,
  rise = true,
}: {
  text: string;
  lit?: boolean;
  rise?: boolean;
}) {
  return (
    <>
      {[...text].map((letter, index) =>
        letter === " " ? (
          <span key={index} aria-hidden="true">
            {" "}
          </span>
        ) : (
          <Fragment key={index}>
            {/* A break opportunity between letters: a long word still wraps inside its box. */}
            {index > 0 && <wbr />}
            <span
              aria-hidden="true"
              className={`motion-letter${rise ? "" : " motion-letter-still"}`}
              style={{ "--motion-order": index } as CSSProperties}
            >
              <span className={lit ? "motion-letter-lit" : undefined}>
                {letter}
              </span>
            </span>
          </Fragment>
        ),
      )}
    </>
  );
}
