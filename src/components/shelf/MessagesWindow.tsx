// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { tint } from "./row-parts";
import v from "./Windows.module.css";

/** The place as it will be, still in outline: you see what is coming without anyone invented. */
export default function MessagesWindow() {
  return (
    <>
      <ul className={v.ghosts} aria-hidden="true" data-messages-later>
        {["var(--skill-speaking)", "var(--tint-flag-a)", "var(--skill-reading)"].map((tone, index) => (
          <li key={tone} style={tint(tone)}>
            <i />
            <span>
              <b style={{ width: `${46 - index * 8}%` }} />
              <em style={{ width: `${88 - index * 14}%` }} />
            </span>
          </li>
        ))}
      </ul>
      <div className={v.caption}>
        <b>Vos conversations seront ici</b>
        <p>Bientôt : écrire à d’autres apprenants et à des enseignants, en français.</p>
      </div>
    </>
  );
}
