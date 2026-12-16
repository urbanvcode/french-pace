// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { connection } from "next/server";
import LibraryList from "@/components/library/LibraryList";
import { ControlLink } from "@/components/ui/ControlButton";
import PageWash from "@/components/ui/PageWash";
import { AddIcon, iconSize } from "@/components/ui/icons";
import { getLibraryItems } from "@/lib/server/library-items";
import s from "./page.module.css";

/**
 * « Mes leçons » (12.22): the library of everything the learner made or practised, in one list.
 * A mixed screen, so it takes the flag wash. Each item still lives and opens where it was made.
 */
export default async function Lessons() {
  await connection();
  const items = await getLibraryItems();
  return (
    <div className={s.page} data-screen="lessons">
      <PageWash />
      <header className={s.hero}>
        <div className={s.heroCopy}>
          <h1 className={s.title}>
            Mes leçons<span className={s.titleDot}>.</span>
          </h1>
          <p>Tout ce que vous avez créé ou pratiqué, au même endroit.</p>
        </div>
        <ControlLink
          href="/new"
          variant="primary"
          size="row"
          icon={<AddIcon size={iconSize.md} />}
        >
          Nouvelle leçon
        </ControlLink>
      </header>
      <LibraryList initialItems={items} />
    </div>
  );
}
