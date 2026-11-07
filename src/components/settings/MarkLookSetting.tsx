"use client";

import { useEffect, useState } from "react";
import Tabs from "@/components/ui/Tabs";
import { readMarkLook, saveMarkLook, subscribeMarkLook, type MarkLookName } from "@/lib/mark-look";
import s from "./MarkLookSetting.module.css";

const TITLE = "Animations de la file, du son et du tuteur";

/**
 * The look of the job, sound and tutor marks (U.8): the colourful set, or the ring and bars. It
 * lives in the queue's Réglages, in its panel and in the app's Réglages, and the shelf's marks
 * read it as soon as it changes, in this tab and in the others.
 */
export default function MarkLookSetting() {
  const [look, setLook] = useState<MarkLookName>("lottie");
  useEffect(() => {
    setLook(readMarkLook());
    return subscribeMarkLook(setLook);
  }, []);
  return (
    <div className={s.setting} data-mark-look-setting>
      <span className={s.label}>{TITLE}</span>
      <Tabs
        label={TITLE}
        value={look}
        onChange={(next: MarkLookName) => {
          setLook(next);
          saveMarkLook(next);
        }}
        items={[
          { id: "lottie", label: "Colorées" },
          { id: "drawn", label: "Anneau et barres" },
        ]}
      />
      <span className={s.hint}>
        Sur cet appareil. Les deux restent immobiles quand rien ne se passe, et s’arrêtent si vous
        réduisez les animations.
      </span>
    </div>
  );
}
