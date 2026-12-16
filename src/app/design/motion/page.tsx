// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { useEffect, useRef, useState } from "react";
import GenerationSparkles from "@/components/GenerationSparkles";
import VoiceOrb from "@/components/VoiceOrb";
import LottieMark from "@/components/ui/LottieMark";
import AnswerRow from "@/components/ui/AnswerRow";
import ControlButton, { ControlGroup } from "@/components/ui/ControlButton";
import Dialog, { Confirmation } from "@/components/ui/Dialog";
import {
  AiIcon,
  BackIcon,
  ContinueIcon,
  CopyIcon,
  CorrectIcon,
  DeleteIcon,
  EditIcon,
  HintIcon,
  LaterIcon,
  MinimizeIcon,
  OpenIcon,
  OptionsIcon,
  RestartIcon,
  SaveIcon,
} from "@/components/ui/icons";
import Popover, { MenuItem } from "@/components/ui/Popover";
import {
  GeneratingState,
  LoadingRow,
  Skeleton,
  Spinner,
} from "@/components/ui/Progress";
import Surface from "@/components/ui/Surface";
import Tooltip from "@/components/ui/Tooltip";
import s from "../_samples/samples.module.css";

const steps = [
  { id: "text", label: "Écriture du texte" },
  { id: "questions", label: "Préparation des questions" },
  { id: "check", label: "Relecture" },
];

function useSteps(running: boolean, onDone?: () => void, every = 1400) {
  const [current, setCurrent] = useState(0);
  const done = current >= steps.length;
  useEffect(() => {
    if (!running || done) return;
    const timer = setTimeout(() => setCurrent(current + 1), every);
    return () => clearTimeout(timer);
  }, [running, current, done, every]);
  useEffect(() => {
    if (done) onDone?.();
    // onDone is read once, when the steps finish.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);
  return { current: Math.min(current, steps.length - 1), done };
}

function Replay({ onClick, label }: { onClick: () => void; label: string }) {
  return (
    <ControlButton variant="icon" tooltip={label} onClick={onClick}>
      <RestartIcon size={16} />
    </ControlButton>
  );
}

function GeneratingMoment() {
  const [run, setRun] = useState(0);
  return (
    <Surface data-moment="generating">
      <div className={s.momentHead}>
        <h2 className={s.sectionTitle}>Création par l’IA</h2>
        <Replay onClick={() => setRun(run + 1)} label="Rejouer la création" />
      </div>
      <GeneratingRun key={run} />
    </Surface>
  );
}

function GeneratingRun() {
  const { current, done } = useSteps(true);
  return (
    <GeneratingState
      title={done ? "Votre lecture est prête" : "Création de votre lecture"}
      note={done ? "Douze questions, à votre niveau." : "Environ une minute."}
      steps={steps}
      current={current}
      done={done}
    />
  );
}

function SavingMoment() {
  const [state, setState] = useState<"idle" | "busy" | "done">("idle");
  useEffect(() => {
    if (state === "idle") return;
    const timer = setTimeout(
      () => setState(state === "busy" ? "done" : "idle"),
      state === "busy" ? 1400 : 1800,
    );
    return () => clearTimeout(timer);
  }, [state]);
  return (
    <Surface data-moment="saving">
      <div className={s.momentHead}>
        <h2 className={s.sectionTitle}>Attente courte</h2>
      </div>
      <div className={s.momentStage}>
        <div className={s.actions}>
          <ControlButton
            variant="primary"
            size="comfortable"
            disabled={state === "busy"}
            icon={
              state === "busy" ? (
                <Spinner />
              ) : state === "done" ? (
                <CorrectIcon size={16} className="motion-mark" />
              ) : (
                <SaveIcon size={16} />
              )
            }
            onClick={() => setState("busy")}
          >
            {state === "busy"
              ? "Enregistrement…"
              : state === "done"
                ? "Enregistré"
                : "Enregistrer"}
          </ControlButton>
        </div>
        <LoadingRow>Ouverture de votre bibliothèque…</LoadingRow>
      </div>
    </Surface>
  );
}

function SkeletonMoment() {
  const [run, setRun] = useState(0);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    setReady(false);
    const timer = setTimeout(() => setReady(true), 1800);
    return () => clearTimeout(timer);
  }, [run]);
  return (
    <Surface data-moment="skeleton">
      <div className={s.momentHead}>
        <h2 className={s.sectionTitle}>Chargement d’un contenu</h2>
        <Replay onClick={() => setRun(run + 1)} label="Rejouer le chargement" />
      </div>
      {ready ? (
        <p className={`${s.quiet} motion-fade-in`}>
          La mairie teste depuis septembre une bibliothèque sans horaires : les
          habitants y entrent avec leur carte et empruntent seuls.
        </p>
      ) : (
        <Skeleton lines={3} label="Chargement du texte" />
      )}
    </Surface>
  );
}

function AnswerMoment() {
  const [run, setRun] = useState(0);
  return (
    <Surface data-moment="answers">
      <div className={s.momentHead}>
        <h2 className={s.sectionTitle}>Réponse juste, réponse fausse</h2>
        <Replay onClick={() => setRun(run + 1)} label="Rejouer les réponses" />
      </div>
      <div key={run} className={s.options}>
        <AnswerRow number={1} state="right" settle disabled note="Juste">
          Ils s’occupent davantage d’animation que de prêt.
        </AnswerRow>
        <AnswerRow number={2} state="wrong" disabled note="Votre réponse">
          Ils ont quitté la bibliothèque pour travailler dans les écoles.
        </AnswerRow>
      </div>
    </Surface>
  );
}

const stages = [
  ["Étape 1", "Choisissez votre niveau."],
  ["Étape 2", "Choisissez un thème."],
  ["Étape 3", "Vérifiez et lancez."],
];

function StepMoment() {
  const [step, setStep] = useState(0);
  const [direction, setDirection] = useState<1 | -1>(1);
  const go = (next: number) => {
    setDirection(next > step ? 1 : -1);
    setStep(next);
  };
  return (
    <Surface data-moment="steps">
      <div className={s.momentHead}>
        <h2 className={s.sectionTitle}>Changement d’étape</h2>
        <ControlGroup aria-label="Étapes">
          <ControlButton
            variant="icon"
            tooltip="Étape précédente"
            disabled={step === 0}
            onClick={() => go(step - 1)}
          >
            <BackIcon size={16} />
          </ControlButton>
          <ControlButton
            variant="icon"
            tooltip="Étape suivante"
            disabled={step === stages.length - 1}
            onClick={() => go(step + 1)}
          >
            <ContinueIcon size={16} />
          </ControlButton>
        </ControlGroup>
      </div>
      <div
        key={step}
        className={`${s.stepCard} ${direction > 0 ? "motion-step-forward" : "motion-step-back"}`}
        data-step={step}
      >
        <b>{stages[step][0]}</b>
        <span className={s.quiet}>{stages[step][1]}</span>
      </div>
    </Surface>
  );
}

function WindowsMoment() {
  const [plain, setPlain] = useState(false);
  const [confirm, setConfirm] = useState(false);
  const [creating, setCreating] = useState(false);
  const [message, setMessage] = useState("");
  return (
    <Surface data-moment="windows">
      <div className={s.momentHead}>
        <h2 className={s.sectionTitle}>Dialogues, menus, infobulles</h2>
      </div>
      <div className={s.kitRow}>
        <ControlButton
          size="comfortable"
          icon={<OpenIcon size={16} />}
          onClick={() => setPlain(true)}
        >
          Ouvrir un dialogue
        </ControlButton>
        <ControlButton
          size="comfortable"
          icon={<DeleteIcon size={16} />}
          onClick={() => setConfirm(true)}
        >
          Supprimer
        </ControlButton>
        <ControlButton
          size="comfortable"
          icon={<AiIcon size={16} />}
          onClick={() => setCreating(true)}
        >
          Créer une lecture
        </ControlButton>
        <Popover
          label="Actions"
          kind="menu"
          trigger={(props) => (
            <ControlButton
              {...props}
              variant="icon"
              size="comfortable"
              tooltip="Plus d’actions"
            >
              <OptionsIcon size={16} />
            </ControlButton>
          )}
        >
          {(close) => (
            <>
              <MenuItem icon={<EditIcon />} onClick={close}>
                Renommer
              </MenuItem>
              <MenuItem icon={<CopyIcon />} onClick={close}>
                Dupliquer
              </MenuItem>
              <MenuItem icon={<DeleteIcon />} danger onClick={close}>
                Supprimer
              </MenuItem>
            </>
          )}
        </Popover>
        <Popover
          label="Indice"
          trigger={(props) => (
            <ControlButton
              {...props}
              size="comfortable"
              icon={<HintIcon size={16} />}
            >
              Indice
            </ControlButton>
          )}
        >
          <span>
            Cherchez le verbe qui dit ce que font les bibliothécaires
            aujourd’hui.
          </span>
        </Popover>
      </div>
      <div className={`${s.kitRow} ${s.rowGap}`}>
        <div className={s.scrollRow} data-scroll-row tabIndex={-1}>
          {["Écouter", "Lire", "Copier", "Traduire", "Noter", "Partager", "Revoir"].map(
            (label) => (
              <ControlButton key={label} variant="icon" tooltip={label}>
                {label[0]}
              </ControlButton>
            ),
          )}
        </div>
        <Tooltip text="Une infobulle sur un texte">
          <span className={s.quiet} tabIndex={0}>
            Survoler ce texte
          </span>
        </Tooltip>
        {message && (
          <span className={`${s.quiet} motion-fade-in`} role="status">
            {message}
          </span>
        )}
      </div>

      <Dialog
        open={plain}
        onClose={() => setPlain(false)}
        title="Choisir un thème"
        description="Le thème oriente le texte et les mots de votre prochaine lecture."
        actions={
          <>
            <ControlButton
              size="comfortable"
              icon={<LaterIcon size={16} />}
              onClick={() => setPlain(false)}
            >
              Plus tard
            </ControlButton>
            <ControlButton
              variant="primary"
              size="comfortable"
              icon={<ContinueIcon size={16} />}
              onClick={() => setPlain(false)}
            >
              Continuer
            </ControlButton>
          </>
        }
      >
        <Popover
          label="Aide sur les thèmes"
          align="start"
          trigger={(props) => (
            <ControlButton
              {...props}
              size="comfortable"
              icon={<HintIcon size={16} />}
            >
              Comment ça marche ?
            </ControlButton>
          )}
        >
          <span>Choisissez un sujet qui vous intéresse vraiment.</span>
        </Popover>
      </Dialog>

      <Confirmation
        open={confirm}
        destructive
        title="Supprimer cette activité ?"
        description="Vos réponses et votre score disparaîtront. Les mots enregistrés restent dans votre vocabulaire."
        onCancel={() => {
          setConfirm(false);
          setMessage("Suppression annulée");
        }}
        onConfirm={() => {
          setConfirm(false);
          setMessage("Activité supprimée");
        }}
      />

      <CreatingDialog open={creating} onClose={() => setCreating(false)} />
    </Surface>
  );
}

function CreatingDialog({
  open,
  onClose,
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [run, setRun] = useState(0);
  const wasOpen = useRef(open);
  useEffect(() => {
    if (open && !wasOpen.current) setRun((value) => value + 1);
    wasOpen.current = open;
  }, [open]);
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Nouvelle lecture"
      actions={
        <ControlButton
          size="comfortable"
          icon={<MinimizeIcon size={16} />}
          onClick={onClose}
        >
          Continuer en arrière-plan
        </ControlButton>
      }
    >
      {open && <GeneratingRun key={run} />}
    </Dialog>
  );
}

function AnimationsMoment() {
  return (
    <Surface data-moment="animations">
      <h2 className={s.sectionTitle}>Animations, tailles réelles</h2>
      <div className={s.lottieReal}>
        <span className={s.lottieRealItem}>
          <GenerationSparkles />
          <span className={s.quiet}>Génération, taille réelle</span>
        </span>
        <span className={s.lottieRealItem}>
          <GenerationSparkles variant="queue" />
          <span className={s.quiet}>File, taille réelle</span>
        </span>
        <span className={s.lottieRealItem}>
          <VoiceOrb />
          <span className={s.quiet}>Voix, taille réelle</span>
        </span>
        <span className={s.lottieRealItem}>
          <VoiceOrb mode="listening" />
          <span className={s.quiet}>Écoute</span>
        </span>
        {(["correct", "results", "ready"] as const).map((name) => (
          <span key={name} className={s.lottieRealItem}>
            <LottieMark name={name} className={s.lottieMoment} />
            <span className={s.quiet}>{name}</span>
          </span>
        ))}
      </div>
    </Surface>
  );
}

export default function MotionSample() {
  return (
    <div className={`${s.narrow} motion-enter`}>
      <h1 className={s.pageTitle}>Mouvement</h1>
      <Surface data-moment="rules">
        <h2 className={s.sectionTitle}>Les règles</h2>
        <dl className={s.rules}>
          <div>
            <dt>Entrer</dt>
            <dd>240 ms, monte de 8 px et apparaît</dd>
          </div>
          <div>
            <dt>Sortir</dt>
            <dd>150 ms, plus vite qu’à l’entrée</dd>
          </div>
          <div>
            <dt>Moment important</dt>
            <dd>420 ms, une seule fois</dd>
          </div>
          <div>
            <dt>Barres et score</dt>
            <dd>700 ms, en ralentissant</dd>
          </div>
          <div>
            <dt>Ce qui bouge</dt>
            <dd>Opacité et transformation seulement</dd>
          </div>
          <div>
            <dt>Moins d’animations</dt>
            <dd>Un fondu de 100 ms, aucun déplacement</dd>
          </div>
        </dl>
      </Surface>
      <AnimationsMoment />
      <div className={s.motionGrid}>
        <GeneratingMoment />
        <AnswerMoment />
        <StepMoment />
        <SavingMoment />
        <SkeletonMoment />
        <WindowsMoment />
      </div>
    </div>
  );
}
