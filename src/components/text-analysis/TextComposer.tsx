"use client";
import { useRef, type ReactNode } from "react";
import {
  BookOpen,
  CheckCheck,
  FileText,
  PencilLine,
  ShieldCheck,
  SpellCheck,
} from "lucide-react";
import { CloseIcon, LoadingIcon } from "@/components/ui/icons";
import AccentKeyboard from "@/components/AccentKeyboard";
import ControlButton from "@/components/ui/ControlButton";
import { analysisWordCount } from "@/lib/text-analysis";
import type { TextMode } from "@/lib/text-workspace";
import s from "./TextAnalysisWorkspace.module.css";

export default function TextComposer({
  mode,
  text,
  onChange,
  onSubmit,
  onTransfer,
  busy,
  disabled,
  initializing = false,
  transferDisabled = false,
  children,
}: {
  mode: TextMode;
  text: string;
  onChange: (value: string) => void;
  onSubmit: () => void;
  onTransfer: () => void;
  busy: boolean;
  disabled: boolean;
  initializing?: boolean;
  transferDisabled?: boolean;
  children?: ReactNode;
}) {
  const scope = useRef<HTMLElement>(null);
  const reading = mode === "reading";
  const count = analysisWordCount(text);
  return (
    <div className={s.composeLayout}>
      <section ref={scope} className={s.editorCard}>
        <header className={s.editorHeading}>
          <span className={s.documentIcon}>
            {reading ? <BookOpen size={20} /> : <PencilLine size={20} />}
          </span>
          <div>
            <h2>
              {reading
                ? "Que souhaitez-vous comprendre ?"
                : "Qu’avez-vous envie d’écrire ?"}
            </h2>
            <p>
              {reading
                ? "Une expression, un article ou quelques paragraphes."
                : "Une pensée, un récit, un message. Le sujet est à vous."}
            </p>
          </div>
        </header>
        <div className={s.editorMeta}>
          <span>
            <FileText size={13} />{" "}
            {reading ? "Texte à explorer" : "Votre brouillon"}
          </span>
          <span>Français · 3 000 mots max.</span>
        </div>
        <textarea
          aria-label={
            reading
              ? "Texte français à analyser"
              : "Votre texte libre en français"
          }
          placeholder={
            reading
              ? "Collez ou saisissez votre texte en français…"
              : "Laissez vos idées prendre forme…"
          }
          lang="fr"
          value={text}
          maxLength={reading ? 120000 : 20000}
          disabled={busy || initializing}
          onChange={(event) => onChange(event.target.value)}
        />
        <div className={s.editorTools}>
          <AccentKeyboard
            scope={scope}
            suggestionsKey={reading ? "text-analysis" : "free-writing"}
            disabled={busy || initializing}
            onInsert={onChange}
          />
        </div>
        <footer className={s.editorFooter}>
          <span
            className={count > 3000 ? s.invalid : s.wordCount}
            aria-live="polite"
          >
            {count.toLocaleString("fr-FR")} <span>/ 3 000 mots</span>
          </span>
          <div className={s.editorActions}>
            <ControlButton
              variant="icon"
              tooltip="Effacer le brouillon"

              aria-label="Effacer le brouillon"
              disabled={!text || busy}
              onClick={() => onChange("")}
            >
              <CloseIcon size={15} />
            </ControlButton>
            <ControlButton
              variant="primary"

              disabled={disabled || busy || count > 3000}
              onClick={onSubmit}
            >
              {busy ? (
                <LoadingIcon size={16} className="spin" />
              ) : reading ? (
                <BookOpen size={16} />
              ) : (
                <CheckCheck size={16} />
              )}
              {busy
                ? reading
                  ? "Analyse en cours…"
                  : "Évaluation en cours…"
                : reading
                  ? "Analyser le texte"
                  : "Évaluer mon texte"}
            </ControlButton>
          </div>
        </footer>
        {children}
      </section>
      <aside
        className={s.composeGuide}
        aria-label={
          reading
            ? "À découvrir dans votre analyse"
            : "À découvrir dans votre bilan"
        }
      >
        <span className={s.kicker}>
          {reading ? "Lire entre les lignes" : "Trouver votre voix"}
        </span>
        <h3>
          {reading
            ? "Du sens aux nuances."
            : "Vos idées. Un français plus juste."}
        </h3>
        <p>
          {reading
            ? "Explorez votre texte à votre rythme, un passage à la fois."
            : "Un regard sur votre écriture pour préparer la prochaine version."}
        </p>
        <div className={s.guideSteps}>
          <div>
            <BookOpen size={17} />
            <div>
              <strong>{reading ? "Comprendre" : "Faire le point"}</strong>
              <span>
                {reading
                  ? "Le sens et la traduction des passages."
                  : "Grammaire, vocabulaire et cohérence."}
              </span>
            </div>
          </div>
          <div>
            <SpellCheck size={17} />
            <div>
              <strong>{reading ? "Observer" : "Affiner"}</strong>
              <span>
                {reading
                  ? "Les mots, les structures et les liens."
                  : "Des corrections expliquées et des suggestions."}
              </span>
            </div>
          </div>
          <div>
            <PencilLine size={17} />
            <div>
              <strong>{reading ? "Retenir" : "Réécrire"}</strong>
              <span>
                {reading
                  ? "Le vocabulaire utile à retrouver plus tard."
                  : "Une version améliorée à retravailler."}
              </span>
            </div>
          </div>
        </div>
        <div className={s.draftNote}>
          <ShieldCheck size={15} />
          <span>
            Brouillon conservé sur cet appareil.
            {!reading && " Le niveau estimé reste indicatif."}
          </span>
        </div>
        <ControlButton
          variant="secondary"
          className={s.transferButton}
          disabled={!text.trim() || busy || transferDisabled}
          onClick={onTransfer}
        >
          {reading ? <PencilLine size={15} /> : <BookOpen size={15} />}
          <span>
            {reading
              ? "Passer ce texte à l’écriture"
              : "Explorer ce texte en lecture"}
          </span>
        </ControlButton>
      </aside>
    </div>
  );
}
