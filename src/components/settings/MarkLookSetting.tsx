"use client";

import { useEffect, useState } from "react";
import Tabs from "@/components/ui/Tabs";
import { readMarkLook, saveMarkLook, type MarkLookName } from "@/lib/mark-look";
import s from "./MarkLookSetting.module.css";

/** The look of the job, sound and tutor marks. U.5 can bring it into the queue's own settings. */
export default function MarkLookSetting() {
  const [look, setLook] = useState<MarkLookName>("lottie");
  useEffect(() => setLook(readMarkLook()), []);
  return (
    <div className={s.setting} data-mark-look-setting>
      <span className={s.label}>Animations de la file, du son et du tuteur</span>
      <Tabs
        label="Animations de la file, du son et du tuteur"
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
    </div>
  );
}
