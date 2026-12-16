// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Scenes for settings, the streak's extras, notifications, the AI connection, voices and backups. */
import {
  AppearanceIcon,
  CancelIcon,
  ConfirmIcon,
  ConnectionIcon,
  CorrectIcon,
  CreditsIcon,
  DataIcon,
  DownloadIcon,
  FreeListenIcon,
  FreeReadIcon,
  FreeSpeakIcon,
  FreeWatchIcon,
  KeyIcon,
  LearningIcon,
  LifeIcon,
  MessageTaskIcon,
  NoticeIcon,
  PremiumVoiceIcon,
  ProfileIcon,
  QuickRoundIcon,
  StorageIcon,
  StreakIcon,
  TutorNavIcon,
  UploadIcon,
  VoiceIcon,
  iconSize,
} from "@/components/ui/icons";
import { Btn, Card, Cap, Mark, Pill, Round, at, kit as k, type SceneDef, type SceneProps } from "./kit";
import w from "./tools.module.css";

const L = (lang: SceneProps["lang"], fr: string, en: string) => (lang === "fr" ? fr : en);

/** A setting's switch, turned on at `on` beats. */
function Switch({ on }: { on: number }) {
  return (
    <span className={k.switch} style={at(on)}>
      <span className={k.knob} />
    </span>
  );
}

/** Settings: the tabs on the left, switches turned on the right. */
function Settings({ lang }: SceneProps) {
  const tabs = [
    [AppearanceIcon, L(lang, "Apparence", "Appearance")],
    [LearningIcon, L(lang, "Apprentissage", "Learning")],
    [ConnectionIcon, L(lang, "IA et connexions", "AI & connections")],
    [VoiceIcon, L(lang, "Audio et voix", "Audio & voices")],
    [DataIcon, L(lang, "Données", "Data")],
  ] as const;
  return (
    <div className={w.settings}>
      <Card className={`${k.in} ${w.rail}`} style={at(0)}>
        {tabs.map(([Icon, name], i) => (
          <span key={name} className={w.railItem}>
            {i === 0 ? <span className={`${w.railLit} ${k.inOut}`} style={at(0.4, { out: 3.6 })} /> : null}
            {i === 1 ? <span className={`${w.railLit} ${k.in}`} style={at(3.6)} /> : null}
            <span className={w.railText} data-spot={i === 1 ? "learn" : undefined}>
              <Icon size={iconSize.sm} />
              {name}
            </span>
          </span>
        ))}
      </Card>
      <span className={w.panels}>
        <Card className={k.out} style={at(0, { out: 3.6 })}>
          <span className={w.settingRow}>
            {L(lang, "Thème sombre", "Dark theme")}
            <Switch on={1.6} />
          </span>
          <span className={w.settingRow}>
            {L(lang, "Menu compact", "Compact menu")}
            <Switch on={2.6} />
          </span>
        </Card>
        <Card className={k.in} style={at(3.8)}>
          <span className={w.settingRow}>
            {L(lang, "Réduire les animations", "Reduce motion")}
            <Switch on={5} />
          </span>
          <span className={w.settingRow}>
            {L(lang, "Aides en anglais", "English helps")}
            <Switch on={6} />
          </span>
          <span className={w.settingRow}>
            {L(lang, "Niveau par défaut", "Default level")}
            <Pill solid>B1</Pill>
          </span>
        </Card>
      </span>
    </div>
  );
}

/** Français libre: pick a way, do it outside the plan, the minutes count for the streak. */
function FreeFrench({ lang }: SceneProps) {
  const ways = [
    [FreeListenIcon, L(lang, "Écouter", "Listen")],
    [FreeWatchIcon, L(lang, "Regarder", "Watch")],
    [FreeReadIcon, L(lang, "Lire", "Read")],
    [FreeSpeakIcon, L(lang, "Parler", "Speak")],
  ] as const;
  return (
    <div className={k.col}>
      <span className={k.row}>
        {ways.map(([Icon, name], i) => (
          <Card key={name} className={`${w.way} ${k.drop}`} style={at(0.3 + i * 0.3)} spot={i === 1 ? "watch" : undefined}>
            <span className={`${w.wayLit} ${i === 1 ? k.in : w.hidden}`} style={at(2.2)} />
            <Mark icon={Icon} />
            <Cap>{name}</Cap>
          </Card>
        ))}
      </span>
      <span className={k.row}>
        <Card className={k.in} style={at(2.8)}>
          <span className={w.settingRow}>
            <span>{L(lang, "Un podcast en français", "A French podcast")}</span>
            <Cap>12 min</Cap>
          </span>
          <Btn icon={CorrectIcon} className={k.press} style={at(5)} spot="done">
            {L(lang, "J'ai terminé", "I'm done")}
          </Btn>
        </Card>
        <span className={k.col}>
          <Pill className={k.pop} style={at(5.6)} solid>
            +12 min
          </Pill>
          <Pill icon={StreakIcon} className={k.pop} style={at(6.4)}>
            {L(lang, "Série assurée !", "Streak secured!")}
          </Pill>
        </span>
      </span>
    </div>
  );
}

/** Daily challenge: quick answers build the combo; three lives. */
function Challenge({ lang }: SceneProps) {
  const rounds = [
    ["la gare", "station"],
    ["le quai", "platform"],
    ["prévoir", "to plan"],
  ];
  return (
    <div className={k.col}>
      <span className={w.gameTop}>
        <Mark icon={QuickRoundIcon} />
        <span className={w.combo}>
          {["×1", "×2", "×3"].map((combo, i) => (
            <span key={combo} className={i < 2 ? k.popOut : k.pop} style={at(1 + i * 2, i < 2 ? { out: 3 + i * 2 } : {})}>
              {combo}
            </span>
          ))}
        </span>
        <span className={w.lives}>
          {[0, 1, 2].map((life) => (
            <LifeIcon key={life} size={iconSize.md} />
          ))}
        </span>
      </span>
      <span className={w.rounds}>
        {rounds.map(([fr, en], i) => (
          <Card key={fr} className={`${w.round} ${i < 2 ? k.inOut : k.in}`} style={at(0.4 + i * 2, i < 2 ? { out: 2.4 + i * 2 } : {})}>
            <span className={k.big} lang="fr">
              {fr}
            </span>
            <span className={k.row}>
              <Pill className={k.press} style={at(1.4 + i * 2)} lang="en">
                {en}
              </Pill>
              <Pill lang="en">{i === 0 ? "train" : i === 1 ? "track" : "to warn"}</Pill>
            </span>
          </Card>
        ))}
      </span>
      <Cap className={k.in} style={at(6.6)}>
        {L(lang, "Trois erreurs et la partie s'arrête.", "Three mistakes and the game ends.")}
      </Cap>
    </div>
  );
}

/** Notifications: the bottom row; the bell gets a badge, its list rises. */
function Notifications({ lang }: SceneProps) {
  const items = [
    [CorrectIcon, L(lang, "Votre écoute « À la gare » est prête", "Your listening « À la gare » is ready")],
    [StreakIcon, L(lang, "13 jours de série !", "13-day streak!")],
    [DownloadIcon, L(lang, "Une nouvelle version est disponible", "A new version is available")],
  ] as const;
  return (
    <div className={w.shelfScene}>
      <Card className={`${w.notices} ${k.in}`} style={at(2.4)}>
        <span className={k.title}>{L(lang, "Notifications", "Notifications")}</span>
        {items.map(([Icon, text], i) => (
          <span key={text} className={`${w.notice} ${k.in}`} style={at(2.8 + i * 0.4)}>
            <Icon size={iconSize.sm} />
            {text}
          </span>
        ))}
      </Card>
      <span className={w.shelf}>
        <Round icon={TutorNavIcon} />
        <span className={w.bellWrap} data-spot="bell">
          <Round icon={NoticeIcon} className={k.press} style={at(2)} />
          <span className={`${w.badge} ${k.pop}`} style={at(0.8)}>
            3
          </span>
        </span>
        <Round icon={MessageTaskIcon} />
        <Round icon={ProfileIcon} />
      </span>
    </div>
  );
}

/** Connecting the AI: two commands in a terminal, then Codex chosen and tested. */
function Connect({ lang }: SceneProps) {
  return (
    <div className={k.split}>
      <Card className={`${k.in} ${w.terminal}`} style={at(0)}>
        <span className={w.cmd}>
          <span className={w.prompt}>&gt;</span>
          <span className={k.type} style={at(0.5, { dur: 2.6, steps: 30 })}>
            npm install -g @openai/codex
          </span>
        </span>
        <span className={w.cmd}>
          <span className={w.prompt}>&gt;</span>
          <span className={k.type} style={at(3.6, { dur: 1.2, steps: 11 })}>
            codex login
          </span>
        </span>
        <Cap className={k.in} style={at(5)}>
          {L(lang, "Connecté avec votre compte ChatGPT", "Signed in with your ChatGPT account")}
        </Cap>
      </Card>
      <Card className={k.slide} style={at(5.6)}>
        <span className={k.title}>{L(lang, "IA et connexions", "AI & connections")}</span>
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          <Pill solid>Codex · Luna</Pill>
          <Pill>Gemini</Pill>
          <Pill icon={KeyIcon}>{L(lang, "Clé API", "API key")}</Pill>
        </span>
        <Btn icon={ConnectionIcon} className={k.press} style={at(7.2)} spot="test">
          {L(lang, "Tester la connexion", "Test the connection")}
        </Btn>
        <Pill icon={CorrectIcon} className={k.pop} style={at(8)} solid>
          {L(lang, "Prêt · gpt-6-luna · 2,1 s", "Ready · gpt-6-luna · 2.1 s")}
        </Pill>
      </Card>
    </div>
  );
}

/** Premium voice: your own key, your balance, and the exact cost confirmed before each recording. */
function Premium({ lang }: SceneProps) {
  return (
    <div className={k.split}>
      <Card className={k.in} style={at(0)}>
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          <Pill icon={VoiceIcon}>{L(lang, "Gratuite", "Free")}</Pill>
          <Pill icon={PremiumVoiceIcon} className={k.press} style={at(1)} tone="listening">
            Premium
          </Pill>
        </span>
        <span className={w.keyField}>
          <KeyIcon size={iconSize.sm} />
          <span className={k.type} style={at(1.6, { dur: 1.6, steps: 12 })}>
            ••••••••••••
          </span>
        </span>
        <Pill icon={CreditsIcon} className={k.pop} style={at(3.4)}>
          {L(lang, "Solde : 12 000 crédits", "Balance: 12,000 credits")}
        </Pill>
      </Card>
      <Card className={`${k.pop} ${w.confirm}`} style={at(4.4)}>
        <span className={k.title}>{L(lang, "Enregistrer en premium ?", "Record in premium?")}</span>
        <span className={w.cost}>1 240 {L(lang, "crédits", "credits")}</span>
        <Cap>{L(lang, "Ce montant exact, une seule fois.", "This exact amount, once.")}</Cap>
        <span className={k.row}>
          <Round icon={CancelIcon} />
          <Round icon={ConfirmIcon} className={k.press} style={at(6.4)} spot="ok" />
        </span>
      </Card>
    </div>
  );
}

/** Backup: one file to keep elsewhere; restore it on any computer. */
function Backup({ lang }: SceneProps) {
  return (
    <div className={w.backup}>
      <Card className={k.in} style={at(0)}>
        <Mark icon={DataIcon} />
        <Btn icon={DownloadIcon} className={k.press} style={at(1.4)} spot="down">
          {L(lang, "Télécharger la sauvegarde", "Download the backup")}
        </Btn>
        <Btn icon={UploadIcon} className={k.press} style={at(6.2)} spot="up">
          {L(lang, "Restaurer une sauvegarde", "Restore a backup")}
        </Btn>
      </Card>
      <span className={`${w.file} ${k.slide}`} style={at(2.2, { dx: "calc(-1 * var(--space-7))" })}>
        <DataIcon size={iconSize.md} />
        frenchprep-2026-12-16.frenchprep
      </span>
      <span className={k.col}>
        {[
          [StorageIcon, L(lang, "Clé USB", "USB stick")],
          [UploadIcon, L(lang, "Votre cloud", "Your cloud")],
          [StorageIcon, L(lang, "Un autre disque", "Another disk")],
        ].map(([Icon, place], i) => (
          <Pill key={place as string} icon={Icon as typeof DataIcon} className={k.in} style={at(3.4 + i * 0.4)}>
            {place as string}
          </Pill>
        ))}
      </span>
    </div>
  );
}

export const toolScenes: Record<string, SceneDef> = {
  reglages: { draw: Settings, pointer: [{ spot: "learn", at: 3.2 }], beats: 7 },
  "francais-libre": { draw: FreeFrench, pointer: [{ spot: "watch", at: 1.8 }, { spot: "done", at: 4.6 }], beats: 7 },
  "defi-du-jour": { draw: Challenge },
  notifications: { draw: Notifications, pointer: [{ spot: "bell", at: 1.6 }], beats: 5 },
  "connexion-ia": { draw: Connect, pointer: [{ spot: "test", at: 6.8 }], beats: 9 },
  "voix-premium": { draw: Premium, pointer: [{ spot: "ok", at: 6 }], beats: 8 },
  sauvegarde: { draw: Backup, pointer: [{ spot: "down", at: 1 }, { spot: "up", at: 5.8 }], beats: 8 },
};
