// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useRouter } from "next/navigation";
import { useTransition } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Tabs from "@/components/ui/Tabs";
import {
  DownloadIcon,
  FrequencyIcon,
  SavedWordIcon,
  iconSize,
} from "@/components/ui/icons";
import s from "./VocabularyLibraryTabs.module.css";

type View = "collection" | "corpus";

/**
 * « Ma collection » and « Répertoire fréquent » (12.9): the two libraries of the dictionary as the
 * shared Tabs at the row height, with the collection's export beside them in a capsule.
 */
export default function VocabularyLibraryTabs({
  view,
  total,
  frequent,
}: {
  view: View;
  total: number;
  frequent: number;
}) {
  const router = useRouter();
  const [, startTransition] = useTransition();
  return (
    <div className={s.bar}>
      <Tabs<View>
        label="Choisir une bibliothèque"
        size="row"
        value={view}
        onChange={(next) =>
          startTransition(() =>
            router.push(`/vocabulary?mode=dictionary&view=${next}`, {
              scroll: false,
            }),
          )
        }
        items={[
          {
            id: "collection",
            label: "Ma collection",
            icon: <SavedWordIcon size={iconSize.md} aria-hidden="true" />,
            count: total,
          },
          {
            id: "corpus",
            label: "Répertoire fréquent",
            icon: <FrequencyIcon size={iconSize.md} aria-hidden="true" />,
            count: frequent,
          },
        ]}
      />
      {view === "collection" && (
        <ControlButton
            variant="icon"
            size="row"
            tooltip="Exporter ma collection"
            onClick={() => window.location.assign("/api/anki")}
          >
            <DownloadIcon size={iconSize.md} />
        </ControlButton>
      )}
    </div>
  );
}
