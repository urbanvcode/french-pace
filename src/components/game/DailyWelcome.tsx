// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useCallback, useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { post } from "@/components/ui";
import { localDate } from "@/lib/schedule/planner";
import type { WelcomePayload } from "@/lib/server/encouragement";
import WelcomeMoment from "./WelcomeMoment";

/** The date the welcome last showed on this device. */
const SEEN_KEY = "frenchprep:welcome-seen";
/** Browser tests set this to see the welcome; otherwise an automated browser never gets it. */
export const WELCOME_TEST_KEY = "frenchprep:welcome-test";
/** One request per page load, whatever the effects do. */
let asked = false;

/**
 * The day's first moment (30 Nov 2026), once a day on the first screen opened: it asks the server
 * what the day holds and shows WelcomeMoment. « Reprendre en douceur » makes today a gentle day back;
 * « Voir le détail » opens Mes progrès. Not on the /design samples.
 */
export default function DailyWelcome() {
  const pathname = usePathname();
  const router = useRouter();
  const [data, setData] = useState<WelcomePayload | null>(null);
  useEffect(() => {
    if (pathname?.startsWith("/design") || asked) return;
    const today = localDate();
    try {
      const forced = localStorage.getItem(WELCOME_TEST_KEY) === "1";
      if ((navigator.webdriver && !forced) || localStorage.getItem(SEEN_KEY) === today) return;
    } catch {
      return;
    }
    // Asked once per page load (development runs effects twice); marked seen once it shows.
    asked = true;
    void fetch(`/api/welcome?date=${today}`, { cache: "no-store" })
      .then((r) => (r.ok ? r.json() : null))
      .then((payload: WelcomePayload | null) => {
        if (!payload) return;
        try {
          localStorage.setItem(SEEN_KEY, today);
        } catch {
          /* Shown anyway; it may show again on the next visit. */
        }
        setData(payload);
      })
      .catch(() => {
        asked = false;
      });
    // Once, on the first screen of the day.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const close = useCallback(() => setData(null), []);
  if (!data) return null;
  return (
    <WelcomeMoment
      data={data}
      onClose={close}
      onGentle={
        data.scheduleId
          ? () =>
              void post(`/api/schedule/${data.scheduleId}/gentle`, { today: localDate() })
                .then(() => router.refresh())
                .catch(() => {})
          : undefined
      }
      onWeek={() => router.push("/progress")}
    />
  );
}
