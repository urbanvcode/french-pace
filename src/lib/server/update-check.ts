// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import "server-only";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import appPackage from "../../../package.json";
import { isNewerRelease } from "../app-version";
import { PROBLEM_REPOSITORY } from "../problem-report";
import { dataPath, installedDataDir } from "../runtime-paths";
import { isTestProcess } from "../test-guard";

/**
 * Looks for a newer FrenchPace on GitHub Releases, at most once a day. The request carries no
 * personal data (GitHub sees an IP address and the app's name), never blocks a page (a stale answer
 * is used while a fresh one is fetched) and can be turned off.
 */
const DAY = 24 * 60 * 60 * 1000;
const cacheFile = () => dataPath("update-check.json");
const settingsFile = () => dataPath("update-settings.json");

export type UpdateInfo = {
  current: string;
  latest: string | null;
  newer: boolean;
  url: string | null;
  notes: string[];
  checkedAt: string | null;
  enabled: boolean;
  install: "installed" | "source";
};

type Cache = {
  latest: string | null;
  url: string | null;
  notes: string[];
  checkedAt: string;
};

export async function updateCheckEnabled() {
  // Tests never reach the network.
  if (
    isTestProcess() ||
    process.env.FRENCHPREP_UPDATE_CHECK?.toLowerCase() === "off"
  )
    return false;
  try {
    return (
      (
        JSON.parse(await readFile(settingsFile(), "utf8")) as {
          check?: boolean;
        }
      ).check !== false
    );
  } catch {
    return true;
  }
}

export async function setUpdateCheckEnabled(check: boolean) {
  await mkdir(dataPath(), { recursive: true });
  await writeFile(settingsFile(), JSON.stringify({ check }), "utf8");
}

async function readCache(): Promise<Cache | null> {
  try {
    return JSON.parse(await readFile(cacheFile(), "utf8")) as Cache;
  } catch {
    return null;
  }
}

/** The release notes as short lines: the bullets of the release text. */
function noteLines(body: string): string[] {
  return body
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => /^[-*] /.test(l))
    .map((l) => l.slice(2).trim())
    .slice(0, 6);
}

let refreshing: Promise<void> | null = null;

async function refresh() {
  try {
    const response = await fetch(
      `https://api.github.com/repos/${PROBLEM_REPOSITORY}/releases/latest`,
      {
        headers: {
          Accept: "application/vnd.github+json",
          "User-Agent": "FrenchPace-update-check",
        },
        signal: AbortSignal.timeout(5000),
        cache: "no-store",
      },
    );
    // A private repository or no release yet: nothing to offer, ask again tomorrow.
    const release = response.ok
      ? ((await response.json()) as {
          tag_name?: string;
          html_url?: string;
          body?: string;
          draft?: boolean;
          prerelease?: boolean;
        })
      : null;
    const usable = release?.tag_name && !release.draft && !release.prerelease;
    const cache: Cache = {
      latest: usable ? release.tag_name!.replace(/^v/i, "") : null,
      url: usable ? (release.html_url ?? null) : null,
      notes: usable ? noteLines(release.body ?? "") : [],
      checkedAt: new Date().toISOString(),
    };
    await mkdir(dataPath(), { recursive: true });
    await writeFile(cacheFile(), JSON.stringify(cache), "utf8");
  } catch {
    // Offline or GitHub unreachable: keep the last answer.
  }
}

/** What is known now; starts a background check when the last one is over a day old. */
export async function updateInfo({ wait = false } = {}): Promise<UpdateInfo> {
  const enabled = await updateCheckEnabled();
  let cache = await readCache();
  const stale = !cache || Date.now() - Date.parse(cache.checkedAt) > DAY;
  if (enabled && stale) {
    refreshing ??= refresh().finally(() => {
      refreshing = null;
    });
    if (wait) {
      await refreshing;
      cache = await readCache();
    }
  }
  const latest = enabled ? (cache?.latest ?? null) : null;
  return {
    current: appPackage.version,
    latest,
    newer: !!latest && isNewerRelease(latest, appPackage.version),
    url: enabled ? (cache?.url ?? null) : null,
    notes: enabled ? (cache?.notes ?? []) : [],
    checkedAt: cache?.checkedAt ?? null,
    enabled,
    install: installedDataDir() ? "installed" : "source",
  };
}
