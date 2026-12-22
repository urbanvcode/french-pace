// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import HelpHome, { type Room } from "@/components/help/HelpHome";
import { helpNews } from "@/lib/server/help-files";
import PageWash from "@/components/ui/PageWash";

export const metadata = { title: "Aide · FrenchPace" };

/** Aide: you ask, or you take a door; `?room=` is the door that is open. */
const ROOMS = ["day", "skills", "words", "app", "film", "about", "tour"];
export default async function Page({ searchParams }: { searchParams: Promise<{ room?: string | string[] }> }) {
  const { room } = await searchParams;
  return (
    <>
      <PageWash />
      <HelpHome room={typeof room === "string" && ROOMS.includes(room) ? (room as Room) : null} news={room === "about" ? await helpNews() : []} />
    </>
  );
}
