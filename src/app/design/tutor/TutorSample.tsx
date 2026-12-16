// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useState } from "react";
import Chip, { ChipRow } from "@/components/ui/Chip";
import Toggle from "@/components/ui/Toggle";
import { directions, scenes, type Direction, type Form, type Scene } from "./content";
import DeskDirection from "./DeskDirection";
import PageDirection from "./PageDirection";
import ThreadDirection from "./ThreadDirection";
import s from "./sample.module.css";

const views = { thread: ThreadDirection, desk: DeskDirection, page: PageDirection };

export default function TutorSample({
  direction: firstDirection,
  form: firstForm,
  scene: firstScene,
  at,
  images: firstImages,
  bare,
}: {
  direction: Direction;
  form: Form;
  scene: Scene;
  at: string;
  images: boolean;
  bare: boolean;
}) {
  const [direction, setDirection] = useState(firstDirection);
  const [form, setForm] = useState(firstForm);
  const [scene, setScene] = useState(firstScene);
  const [images, setImages] = useState(firstImages);
  const View = views[direction];
  const place = at || (["wait", "error", "offline"].includes(scene) ? "end" : "");
  return (
    <div
      className={s.root}
      data-sample-root
      data-direction={direction}
      data-form={form}
      data-scene={scene}
      data-bare={bare || undefined}
    >
      {!bare && (
        <div className={s.picker}>
          <ChipRow label="Direction" className={s.pickerRow}>
            {directions.map((item) => (
              <Chip
                key={item.id}
                selected={item.id === direction}
                onClick={() => setDirection(item.id)}
              >
                {item.label}
              </Chip>
            ))}
          </ChipRow>
          <ChipRow label="Forme" className={s.pickerRow}>
            <Chip selected={form === "full"} onClick={() => setForm("full")}>
              Page
            </Chip>
            <Chip selected={form === "mini"} onClick={() => setForm("mini")}>
              Fenêtre
            </Chip>
          </ChipRow>
          <ChipRow label="Moment" className={s.pickerRow}>
            {scenes.map((item) => (
              <Chip
                key={item.id}
                selected={item.id === scene}
                onClick={() => setScene(item.id)}
              >
                {item.label}
              </Chip>
            ))}
          </ChipRow>
          <Toggle
            label="Images acceptées"
            checked={images}
            onChange={(event) => setImages(event.target.checked)}
          />
        </div>
      )}
      <View
        key={`${direction}-${form}-${scene}`}
        form={form}
        scene={scene}
        at={place}
        images={images}
      />
    </div>
  );
}
