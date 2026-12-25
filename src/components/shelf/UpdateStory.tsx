// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import SurfaceButton from "@/components/ui/SurfaceButton";
import { ConfirmIcon, GoIcon, NextIcon, iconSize } from "@/components/ui/icons";
import { told, type AppMessage } from "@/lib/app-messages";
import { PROBLEM_REPOSITORY } from "@/lib/problem-report";
import { LanguageSwitch, toned, versionName } from "./MessagesWindow";
import UpdateDrawing from "./UpdateDrawing";
import s from "./UpdateStory.module.css";

const md = { size: iconSize.md, "aria-hidden": true } as const;
/** An update told in full: a chapter for each change, and the whole changelog on GitHub. */
export default function UpdateStory({ message, english, onEnglish, onClose }: { message: AppMessage; english: boolean; onEnglish: (english: boolean) => void; onClose: () => void }) {
  const [at, setAt] = useState(0), one = message.changes[at], next = message.changes[at + 1], name = versionName(message.version, english), text = told(one, english), fr = !english;
  return (
    <Dialog open onClose={onClose} title={name} label={name} size="full" look="window" closeButton className={s.story}>
      <div className={s.book} lang={english ? "en" : "fr"} style={toned(one.tone)}>
        <nav aria-label="Les nouveautés">
          <h2>{name.replace(/ \S+$/, "")} <b>{name.split(" ").at(-1)}</b></h2>
          <ol>{message.changes.map((item, index) => <li key={item.title} style={toned(item.tone)}><SurfaceButton aria-current={index === at || undefined} onClick={() => setAt(index)}><i><UpdateDrawing name={item.drawing} /></i>{told(item, english).title}</SurfaceButton></li>)}</ol>
          <ControlLink variant="quiet" size="row" href={`https://github.com/${PROBLEM_REPOSITORY}/blob/main/CHANGELOG.md`} target="_blank" rel="noreferrer" icon={<GoIcon {...md} />}>{fr ? "Tout le journal" : "Full changelog"}</ControlLink>
        </nav>
        <article key={one.title} className="motion-fade-in">
          <LanguageSwitch english={english} onChange={onEnglish} />
          <figure><UpdateDrawing name={one.drawing} /></figure>
          <h3>{text.title}</h3>
          <p>{text.more}</p>
          <ul>{text.points.map(([title, text], index) => <li key={title}><b>{index + 1}</b><span><strong>{title}</strong>{text}</span></li>)}</ul>
          <footer>
            <ControlLink size="row" href={one.href} icon={<GoIcon {...md} />} onClick={onClose}>{text.go}</ControlLink>
            {next ? <ControlButton variant="primary" size="row" icon={<NextIcon {...md} />} onClick={() => setAt(at + 1)}>{told(next, english).title}</ControlButton> : <ControlButton variant="primary" size="row" icon={<ConfirmIcon {...md} />} onClick={onClose}>{fr ? "J’ai tout lu" : "Done reading"}</ControlButton>}
          </footer>
        </article>
      </div>
    </Dialog>
  );
}
