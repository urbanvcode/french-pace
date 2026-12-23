// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useState } from "react";
import ControlButton from "@/components/ui/ControlButton";
import Dialog from "@/components/ui/Dialog";
import PageWash from "@/components/ui/PageWash";
import Tabs from "@/components/ui/Tabs";
import Trouble from "@/components/ui/Trouble";
import { useConfirmDialog } from "@/components/ui/ConfirmDialog";
import ActivityPreparationProgress from "@/components/flashcards/ActivityPreparationProgress";
import { DeleteIcon, ExpandIcon, PlayIcon, iconSize } from "@/components/ui/icons";
import type { ActivityPreparation } from "@/lib/activity-preparation";
import { readPopupLook, savePopupLook, type PopupLook } from "@/lib/popup-look";
import { PROBLEM_TONES, problemOf, type During } from "@/lib/problem";
import { skillColors } from "@/lib/skill-appearance";
import s from "./page.module.css";

/* A sample: the app's own popups, and every error it can show, with made-up messages. Nothing is made or deleted. */
const md = { size: iconSize.md, "aria-hidden": true } as const;
const ERRORS: { message: string; during: During; when: string }[] = [
  { when: "Le plus fréquent chez vous", during: "making", message: "L’activité n’a pas pu être validée après 6 essais de rédaction et de correction." },
  { when: "Votre abonnement IA est épuisé pour l’instant", during: "making", message: "Le service d’IA a atteint sa limite d’utilisation. Réessayez plus tard." },
  { when: "Trop d’attente", during: "making", message: "Le service IA met trop de temps à répondre. La préparation a été arrêtée." },
  { when: "Le service est saturé", during: "correcting", message: "503 UNAVAILABLE: high demand" },
  { when: "Clé ou compte à revoir", during: "making", message: "Choisissez un fournisseur IA pour commencer." },
  { when: "L’application ou Internet ne répond plus", during: "correcting", message: "Failed to fetch" },
  { when: "Une réponse incomplète", during: "making", message: "L’IA a renvoyé une série invalide ou incomplète après trois essais." },
  { when: "Vous l’avez arrêtée", during: "making", message: "Génération arrêtée." },
  { when: "L’application s’est fermée", during: "correcting", message: "La correction a été interrompue." },
  { when: "Deux fenêtres à la fois", during: "saving", message: "Cette pratique est déjà en préparation dans une autre fenêtre." },
  { when: "Tout le reste", during: "saving", message: "Erreur inattendue (code 500)." },
];
const STAGES: ActivityPreparation["stage"][] = ["queued", "content", "checking", "saving", "ready"];

export default function Popups() {
  const [look, setLook] = useState<PopupLook>("band"), [error, setError] = useState<number | null>(null), [started, setStarted] = useState(0), [tick, setTick] = useState(0);
  const { confirm, confirmDialog } = useConfirmDialog();
  useEffect(() => setLook(readPopupLook()), []);
  useEffect(() => { if (!started) return; const timer = setInterval(() => setTick((now) => Math.min(4, now + 1)), 3500); return () => clearInterval(timer); }, [started]);
  const shown = error === null ? null : ERRORS[error], stage = STAGES[tick];
  return (
    <div className={s.page}>
      <PageWash skill="reading" />
      <section>
        <h1>Les fenêtres</h1>
        <Tabs label="Leur ouverture" value={look} onChange={(next) => { setLook(next); savePopupLook(next); }} items={[{ id: "band", label: "La bande" }, { id: "window", label: "La fenêtre" }, { id: "open", label: "Sans cadre" }]} />
        <div className={s.row}>
          <ControlButton variant="primary" size="row" icon={<PlayIcon {...md} />} onClick={() => { setTick(0); setStarted(Date.now()); }}>Préparation</ControlButton>
          <ControlButton size="row" icon={<DeleteIcon {...md} />} onClick={() => void confirm({ title: "Supprimer cette pratique ?", message: "L’exercice, son brouillon et ses corrections quittent l’historique.", confirmLabel: "Supprimer", destructive: true })}>Une question</ControlButton>
        </div>
      </section>
      <h2>Quand ça ne marche pas</h2>
      {ERRORS.map(({ message, during, when }, index) => (
        <article key={message}>
          <header><b>{when}</b><ControlButton size="row" icon={<ExpandIcon {...md} />} onClick={() => setError(index)}>L’ouvrir</ControlButton></header>
          <Trouble message={message} during={during} where="Sample" onRetry={() => {}} />
        </article>
      ))}
      <Dialog open={!!shown} onClose={() => setError(null)} title="Préparation" label="Préparation de votre activité" size="large" closeButton tone={shown ? PROBLEM_TONES[problemOf(shown.message).mood] : undefined} minimize={{ title: shown ? problemOf(shown.message).title : "", state: "failed" }}>
        {shown && <Trouble message={shown.message} during={shown.during} where="Sample" onRetry={() => setError(null)} onClose={() => setError(null)} />}
      </Dialog>
      <Dialog open={!!started} onClose={() => setStarted(0)} title="Préparation" label="Préparation de votre activité" size="large" closeButton tone={skillColors.reading} minimize={{ title: stage === "ready" ? "Votre activité est prête" : "On prépare votre activité", state: stage === "ready" ? "ready" : "working", share: tick / 4, startedAt: started }}>
        <ActivityPreparationProgress preparation={{ stage, startedAt: started }} skill="reading" />
      </Dialog>
      {confirmDialog}
    </div>
  );
}
