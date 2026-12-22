// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ReactNode } from "react";
import s from "./PageHero.module.css";

/** The page's first card: where you can be, the sentence that says where you are, then its controls. */
export default function PageHero({ top, title, note, children }: { top: ReactNode; title: string; note?: string; children?: ReactNode }) {
  return (
    <header className={s.hero}>
      <div className={s.top}>{top}</div>
      <div className={s.words}>
        <h1>{title}</h1>
        {note && <p>{note}</p>}
      </div>
      {children && <div className={s.controls}>{children}</div>}
    </header>
  );
}
