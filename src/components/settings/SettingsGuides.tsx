// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { ControlLink } from "@/components/ui/ControlButton";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import {
  AudioFileIcon,
  CommandIcon,
  ConnectionIcon,
  LessonIcon,
  OpenIcon,
  iconSize,
} from "@/components/ui/icons";
import s from "./SettingsPage.module.css";

const external = { target: "_blank", rel: "noreferrer" } as const;

/** Réglages, Guides: how to run the app, the manual AI accounts, the audio tools and the exams. */
export default function SettingsGuides({ en }: { en: boolean }) {
  const open = <OpenIcon size={iconSize.sm} aria-hidden="true" />;
  return (
    <>
      <SettingsPanel
        icon={<CommandIcon size={iconSize.md} />}
        title={en ? "Run FrenchPace locally" : "Lancer FrenchPace en local"}
        meta={
          en
            ? "Start FrenchPace.cmd installs missing dependencies, prepares the database, starts the app and opens your browser."
            : "Start FrenchPace.cmd installe les dépendances manquantes, prépare la base, démarre l’application et ouvre le navigateur."
        }
      >
        <SettingRow
          stack
          label={en ? "Commands" : "Commandes"}
          meta={
            en
              ? "For Codex MCP, run Connect Codex MCP.cmd once, then restart Codex."
              : "Pour Codex MCP, lancez Connect Codex MCP.cmd une fois, puis redémarrez Codex."
          }
        >
          <pre className={s.code}>
            {en
              ? "In the FrenchPace folder:"
              : "Dans le dossier de FrenchPace :"}
            {"\n"}Start FrenchPace.cmd{"\n"}Connect Codex MCP.cmd
          </pre>
        </SettingRow>
      </SettingsPanel>
      <SettingsPanel
        icon={<ConnectionIcon size={iconSize.md} />}
        title={en ? "Your existing AI accounts" : "Vos comptes IA existants"}
        meta={
          en
            ? "Use ChatGPT, Gemini or Claude by hand: copy a prompt, then paste the answer back into FrenchPace."
            : "Utilisez ChatGPT, Gemini ou Claude à la main : copiez une demande, puis collez la réponse dans FrenchPace."
        }
      >
        <div className={s.links}>
          {[
            ["ChatGPT", "https://chatgpt.com"],
            ["Gemini", "https://gemini.google.com"],
            ["Claude", "https://claude.ai"],
          ].map(([name, url]) => (
            <ControlLink key={name} href={url} icon={open} {...external}>
              {name}
            </ControlLink>
          ))}
        </div>
      </SettingsPanel>
      <SettingsPanel
        icon={<AudioFileIcon size={iconSize.md} />}
        title={
          en ? "YouTube and audio extraction" : "YouTube et extraction audio"
        }
        meta={
          en
            ? "Install yt-dlp and FFmpeg to extract subtitles and authentic audio."
            : "Installez yt-dlp et FFmpeg pour extraire les sous-titres et l’audio authentique."
        }
      >
        <pre className={s.code}>YT_DLP_PATH=yt-dlp{"\n"}FFMPEG_PATH=ffmpeg</pre>
      </SettingsPanel>
      <SettingsPanel
        icon={<LessonIcon size={iconSize.md} />}
        title={en ? "TCF Canada and TEF Canada" : "TCF Canada et TEF Canada"}
        meta={
          en
            ? "Prepare listening, reading and writing with authentic resources from A1 to C2."
            : "Préparez la compréhension orale, la compréhension écrite et l’expression écrite avec des ressources authentiques, de A1 à C2."
        }
      >
        <div className={s.links}>
          <ControlLink
            href="https://www.france-education-international.fr/test/tcf-canada"
            icon={open}
            {...external}
          >
            {en ? "TCF Canada format" : "Format du TCF Canada"}
          </ControlLink>
          <ControlLink
            href="https://www.lefrancaisdesaffaires.fr/en/candidate/test-evaluation-francais/tef-canada/examination/"
            icon={open}
            {...external}
          >
            {en ? "TEF Canada format" : "Format du TEF Canada"}
          </ControlLink>
        </div>
      </SettingsPanel>
    </>
  );
}
