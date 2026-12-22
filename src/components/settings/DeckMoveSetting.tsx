// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import DeckCard, { StepDots } from "@/components/ui/DeckCard";
import SettingsPanel, { SettingRow } from "@/components/ui/SettingsPanel";
import Tabs from "@/components/ui/Tabs";
import t from "@/components/ui/Type.module.css";
import { CardsIcon, NextIcon, PreviousIcon, iconSize } from "@/components/ui/icons";
import { readDeckMove, saveDeckMove, type DeckMove } from "@/lib/deck-move";
import s from "./DeckMoveSetting.module.css";

const SAMPLES = ["Le sentier montait doucement.", "Il était déjà parti quand je suis arrivé.", "Nous avons marché longtemps avant la pluie."];

/** How a question card gives way to the next, with a small deck to try each way on. */
export default function DeckMoveSetting({ en = false }: { en?: boolean }) {
  const label = en ? "Changing cards" : "Passage d’une carte à l’autre";
  const [move, setMove] = useState<DeckMove>("off");
  const [shown, setShown] = useState<{ at: number; way?: "forward" | "back" }>({ at: 0 });
  useEffect(() => setMove(readDeckMove()), []);
  const turn = (step: 1 | -1) => setShown(({ at }) => ({ at: at + step, way: step > 0 ? "forward" : "back" }));
  const place = ((shown.at % SAMPLES.length) + SAMPLES.length) % SAMPLES.length;
  return (
    <SettingsPanel
      icon={<CardsIcon size={iconSize.md} />}
      title={en ? "Question cards" : "Cartes de questions"}
      meta={en ? "In the grammar and vocabulary workshops, and when you go through a quiz’s answers." : "Dans les ateliers de grammaire et de vocabulaire, et quand vous revoyez les réponses d’un quiz."}
    >
      <SettingRow
        data-deck-move-setting
        label={label}
        meta={
          move === "off"
            ? en ? "The top card slides off; the next one was waiting under it." : "La carte du dessus glisse sur le côté ; la suivante attendait dessous."
            : move === "under"
              ? en ? "The top card lifts up and goes back under the deck." : "La carte du dessus se soulève et repasse sous le paquet."
              : en ? "The card stays where it is; only its text changes." : "La carte ne bouge pas ; seul son texte change."
        }
        info={en ? "Cards don’t move if you reduce motion." : "Les cartes ne bougent pas si vous réduisez les animations."}
        control={
          <Tabs
            label={label}
            value={move}
            onChange={(next: DeckMove) => {
              saveDeckMove(next);
              setMove(next);
              turn(1);
            }}
            items={[
              { id: "off", label: en ? "Off the top" : "Par-dessus" },
              { id: "under", label: en ? "Under the deck" : "Sous le paquet" },
              { id: "still", label: en ? "In place" : "Sur place" },
            ]}
          />
        }
      />
      <div className={s.sample}>
        <DeckCard
          key={shown.at}
          deal={shown.way}
          className={s.deck}
          aria-label={en ? "Sample card" : "Carte d’essai"}
          head={
            <>
              <StepDots done={place} total={SAMPLES.length} />
              <ControlGroup aria-label={en ? "Try the movement" : "Essayer le mouvement"}>
                <ControlButton variant="icon" size="row" tooltip={en ? "Previous card" : "Carte précédente"} aria-label={en ? "Previous card" : "Carte précédente"} onClick={() => turn(-1)}>
                  <PreviousIcon size={iconSize.md} aria-hidden="true" />
                </ControlButton>
                <ControlButton variant="icon" size="row" tooltip={en ? "Next card" : "Carte suivante"} aria-label={en ? "Next card" : "Carte suivante"} onClick={() => turn(1)}>
                  <NextIcon size={iconSize.md} aria-hidden="true" />
                </ControlButton>
              </ControlGroup>
            </>
          }
        >
          <p className={`${t.body} ${s.text}`} lang="fr">{SAMPLES[place]}</p>
        </DeckCard>
      </div>
    </SettingsPanel>
  );
}
