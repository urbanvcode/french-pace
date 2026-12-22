// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useState, type CSSProperties } from "react";
import ControlButton, { ControlLink } from "@/components/ui/ControlButton";
import Toggle from "@/components/ui/Toggle";
import { CorrectIcon, DataIcon, DownloadIcon, LicenceIcon, LoadingIcon, NextIcon, OfflineIcon, PauseIcon, PrivacyIcon, RefreshIcon, TermsIcon, iconSize } from "@/components/ui/icons";
import SurfaceButton from "@/components/ui/SurfaceButton";
import QuotedText from "@/components/ui/QuotedText";
import type { HelpLang } from "@/lib/help-content";
import { about } from "@/lib/help-content";
import { PROBLEM_REPOSITORY } from "@/lib/problem-report";
import appPackage from "../../../package.json";
import { LEGAL_PAGES } from "./HelpLegal";
import s from "./Help.module.css";

type Info = { current: string; latest: string | null; newer: boolean; url: string | null; enabled: boolean };
export type State = "checking" | "latest" | "newer" | "unknown" | "off";
export const mine = appPackage.version.replace("+", ".");

/** Where this copy stands: the newest, behind, or not known. */
export function useVersion() {
  const [info, setInfo] = useState<Info | null>(null);
  const [checking, setChecking] = useState(true);
  const ask = useCallback(async (url: string, init?: RequestInit) => {
    setChecking(true);
    const next = await fetch(url, { cache: "no-store", ...init })
      .then((response) => (response.ok ? (response.json() as Promise<Info>) : null))
      .catch(() => null);
    setInfo((before) => next ?? before);
    setChecking(false);
  }, []);
  useEffect(() => void ask("/api/app/update"), [ask]);
  const state: State = checking ? "checking" : !info ? "unknown" : !info.enabled ? "off" : info.newer ? "newer" : info.latest ? "latest" : "unknown";
  return {
    state,
    enabled: info?.enabled ?? true,
    latest: info?.latest ?? "",
    url: info?.url ?? null,
    /** GitHub now, rather than today's answer. */
    check: () => ask("/api/app/update?now=1"),
    setEnabled: (enabled: boolean) => ask("/api/app/update", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ enabled }) }),
  };
}
export type Version = ReturnType<typeof useVersion>;

const ICONS = { checking: LoadingIcon, latest: CorrectIcon, newer: DownloadIcon, unknown: OfflineIcon, off: PauseIcon };
export function words(state: State, latest: string, lang: HelpLang) {
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  return {
    checking: [x("Un instant…", "One moment…"), x("Recherche d’une nouvelle version", "Looking for a new version")],
    latest: [x("Vous êtes à jour", "You’re up to date"), `Version ${mine}`],
    newer: [x("Mise à jour prête", "Update ready"), `${mine} → ${latest}`],
    unknown: [`Version ${mine}`, x("Vérification impossible", "Couldn’t check")],
    off: [`Version ${mine}`, x("Vérification coupée", "Checks are off")],
  }[state];
}

/** The sign: one round mark whose picture and colour say the state. */
export function VersionMark({ state, big = false }: { state: State; big?: boolean }) {
  const Icon = ICONS[state];
  return (
    <i className={s.mark} data-state={state} data-big={big || undefined}>
      <Icon size={big ? iconSize.xl : iconSize.lg} aria-hidden="true" />
    </i>
  );
}

/** « À propos »: where this copy stands, what is new, and the small print. */
export default function About({ lang, version, news }: { lang: HelpLang; version: Version; news: string[] }) {
  const x = (fr: string, en: string) => (lang === "fr" ? fr : en);
  const { state, enabled, latest, url, check, setEnabled } = version;
  const [title, line] = words(state, latest, lang);
  const newer = state === "newer";
  return (
    <div className={s.stack}>
      <section className={s.release} style={{ "--tone": newer ? "var(--tint-flag-b)" : "var(--tint-flag-a)" } as CSSProperties}>
        <div aria-live="polite">
          <VersionMark state={state} big />
          <h2>{title}</h2>
          <p>{line}</p>
          {newer ? (
            <ControlLink href={url ?? `https://github.com/${PROBLEM_REPOSITORY}/releases`} target="_blank" rel="noreferrer" variant="primary" size="row" icon={<DownloadIcon size={iconSize.md} aria-hidden="true" />}>
              {x("Obtenir la mise à jour", "Get the update")}
            </ControlLink>
          ) : (
            <ControlButton size="row" icon={<RefreshIcon size={iconSize.md} aria-hidden="true" />} disabled={state === "checking" || state === "off"} onClick={() => void check()}>
              {about.checkNow[lang]}
            </ControlButton>
          )}
        </div>
        <div>
          <h2>{x("Les nouveautés que vous avez", "What’s new in yours")}</h2>
          <ul lang="en">
            {news.map((item) => (
              <li key={item}>
                <QuotedText text={item} />
              </li>
            ))}
          </ul>
          <Toggle layout="row" label={about.updatesCheck[lang]} hint={x("Une demande à GitHub, sans rien sur vous", "One request to GitHub, with nothing about you")} checked={enabled} disabled={state === "checking"} onChange={(event) => void setEnabled(event.target.checked)} />
        </div>
      </section>
      <ul className={`${s.card} ${s.last}`}>
        {LEGAL_PAGES.map(({ id, href, fr, en, Icon }) => (
          <li key={id}>
            <SurfaceButton href={href}>
              <i>
                <Icon size={iconSize.md} aria-hidden="true" />
              </i>
              {x(fr, en)}
              <NextIcon size={iconSize.sm} aria-hidden="true" />
            </SurfaceButton>
          </li>
        ))}
      </ul>
    </div>
  );
}
