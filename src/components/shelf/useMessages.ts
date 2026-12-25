// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import { messagesFor } from "@/lib/app-messages";
import appPackage from "../../../package.json";

const KEY = "frenchprep:messages";
type Kept = { read: string[]; gone: string[]; /** Read in English, once chosen on any of them. */ english?: boolean };
const EMPTY: Kept = { read: [], gone: [] };
const all = messagesFor(appPackage.version);

/** The messages of this version and those before, read and put away on this device. */
export function useMessages() {
  const [kept, setKept] = useState<Kept | null>(null);
  useEffect(() => { try { const saved = JSON.parse(localStorage.getItem(KEY) || "null"); setKept(saved && Array.isArray(saved.read) && Array.isArray(saved.gone) ? saved : EMPTY); } catch { setKept(EMPTY); } }, []);
  const change = (next: Kept) => { setKept(next); try { localStorage.setItem(KEY, JSON.stringify(next)); } catch { /* until the next reload */ } };
  const list = kept ? all.filter((one) => !kept.gone.includes(one.version)) : [], now = kept ?? EMPTY;
  return {
    list,
    english: !!now.english,
    setEnglish: (english: boolean) => change({ ...now, english }),
    /** Nothing until this device has said what it has read, so the count never flashes. */
    unread: list.filter((one) => !now.read.includes(one.version)),
    readAll: () => change({ ...now, read: all.map((one) => one.version) }),
    remove: (version: string) => change({ ...now, gone: [...now.gone, version] }),
    restore: (version: string) => change({ ...now, gone: now.gone.filter((one) => one !== version) }),
  };
}
export type Messages = ReturnType<typeof useMessages>;
