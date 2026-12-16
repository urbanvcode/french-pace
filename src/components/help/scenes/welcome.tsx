// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Scenes for the first-visit welcome: one small picture per step, in the logo's flag colours. */
import {
  AiIcon,
  CorrectIcon,
  DarkThemeIcon,
  DateIcon,
  DemoIcon,
  DialogueIcon,
  DurationIcon,
  ExamIcon,
  FreeReadIcon,
  LevelIcon,
  LightThemeIcon,
  ListenIcon,
  MenuFullIcon,
  PlayIcon,
  PremiumVoiceIcon,
  TourIcon,
  WritingAidIcon,
} from "@/components/ui/icons";
import Brand from "@/components/ui/Brand";
import { Btn, Card, Cap, Lines, Mark, Pill, at, kit as k, type SceneDef, type SceneProps } from "./kit";
import w from "./welcome.module.css";

const L = (lang: SceneProps["lang"], fr: string, en: string) => (lang === "fr" ? fr : en);

/** The logo arrives, then the four skills gather around it and the levels line up. */
function Intro({ lang }: SceneProps) {
  const skills = [
    { tone: "listening", icon: ListenIcon, fr: "Écouter", en: "Listen" },
    { tone: "reading", icon: FreeReadIcon, fr: "Lire", en: "Read" },
    { tone: "writing", icon: WritingAidIcon, fr: "Écrire", en: "Write" },
    { tone: "speaking", icon: DialogueIcon, fr: "Parler", en: "Speak" },
  ];
  return (
    <div className={k.col}>
      <span className={`${k.pop} ${w.logo}`} style={at(0)}>
        <Brand variant="logo" size="lg" />
      </span>
      <span className={k.row}>
        {skills.map((skill, i) => (
          <Pill key={skill.tone} icon={skill.icon} tone={skill.tone} className={k.in} style={at(1.4 + i * 0.4)}>
            {L(lang, skill.fr, skill.en)}
          </Pill>
        ))}
      </span>
      <Cap className={k.in} style={at(3.4)}>
        A1 → C2 · {L(lang, "à votre rythme", "at your own pace")}
      </Cap>
    </div>
  );
}

/** A small window turns from light to dark while the menu folds to compact. */
function Looks({ lang }: SceneProps) {
  return (
    <div className={k.split}>
      <Card className={`${k.slide} ${w.window}`} style={at(0)}>
        <span className={w.dark} style={at(2.6)} aria-hidden="true" />
        <span className={w.windowRow}>
          <span className={w.menu} style={at(4.4)} />
          <Lines n={4} />
        </span>
      </Card>
      <span className={k.col}>
        <Pill icon={LightThemeIcon} className={k.in} style={at(0.8)}>
          {L(lang, "Clair", "Light")}
        </Pill>
        <span className={k.in} style={at(1.2)}>
          <Pill icon={DarkThemeIcon} className={k.press} style={at(2.6)} spot="dark">
            {L(lang, "Sombre", "Dark")}
          </Pill>
        </span>
        <span className={k.in} style={at(1.6)}>
          <Pill icon={MenuFullIcon} className={k.press} style={at(4.4)} spot="menu">
            {L(lang, "Compact", "Compact")}
          </Pill>
        </span>
      </span>
    </div>
  );
}

/** The level ladder climbs A1 to C2; B1 is chosen and says what it means. */
function Level({ lang }: SceneProps) {
  const levels = ["A1", "A2", "B1", "B2", "C1", "C2"];
  return (
    <div className={k.col}>
      <span className={w.ladder}>
        {levels.map((level, i) => (
          <span
            key={level}
            className={`${w.step} ${level === "B1" ? k.press : k.drop}`}
            style={{ ...at(0.3 + i * 0.35), ["--h" as string]: i + 1 }}
            data-spot={level === "B1" ? "b1" : undefined}
          >
            {level}
          </span>
        ))}
      </span>
      <Pill icon={LevelIcon} className={k.pop} style={at(4.2)}>
        B1 · {L(lang, "Autonome", "Independent")}
      </Pill>
    </div>
  );
}

/** A goal, then the weeks fill in day by day, with the minutes a day. */
function Plan({ lang }: SceneProps) {
  const days = Array.from({ length: 15 }, (_, i) => i);
  return (
    <div className={k.split}>
      <span className={k.col}>
        <Pill icon={ExamIcon} className={k.in} style={at(0)}>
          TCF Canada
        </Pill>
        <Pill icon={DurationIcon} className={k.in} style={at(0.5)}>
          {L(lang, "20 min par jour", "20 min a day")}
        </Pill>
        <Pill icon={DateIcon} className={k.in} style={at(1)}>
          {L(lang, "Lun – Ven", "Mon – Fri")}
        </Pill>
      </span>
      <Card className={k.slide} style={at(0.6)}>
        <span className={w.calendar}>
          {days.map((day) => (
            <span key={day} className={`${w.day} ${k.pop}`} style={at(1.8 + day * 0.18)} />
          ))}
        </span>
        <Cap className={k.in} style={at(5)}>
          {L(lang, "Votre programme, jour par jour", "Your plan, day by day")}
        </Cap>
      </Card>
    </div>
  );
}

/** FrenchPace and your own AI, joined by a line; then « connecté ». */
function Connect({ lang }: SceneProps) {
  return (
    <div className={k.col}>
      <span className={w.link}>
        <Card className={k.pop} style={at(0)}>
          <Brand variant="mark" size="md" />
        </Card>
        <span className={`${w.wire} ${k.grow}`} style={at(1, { dur: 2 })} />
        <Card className={k.pop} style={at(0.5)}>
          <Mark icon={AiIcon} />
        </Card>
      </span>
      <Pill icon={CorrectIcon} className={k.pop} style={at(3.4)}>
        {L(lang, "Votre compte, vos crédits", "Your account, your credits")}
      </Pill>
    </div>
  );
}

/** A demo activity, ready to play without any AI, beside the tour. */
function Start({ lang }: SceneProps) {
  return (
    <div className={k.col}>
      <Card className={k.slide} style={at(0)}>
        <span className={w.head}>
          <Mark icon={ListenIcon} tone="listening" />
          <span className={k.title}>{L(lang, "À la gare", "At the station")}</span>
        </span>
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          <Pill icon={DemoIcon} className={k.in} style={at(1)}>
            {L(lang, "Démo", "Demo")}
          </Pill>
          <Pill icon={PremiumVoiceIcon} className={k.in} style={at(1.4)}>
            {L(lang, "Voix premium", "Premium voice")}
          </Pill>
        </span>
      </Card>
      <span className={k.row}>
        <span className={k.in} style={at(2.2)}>
          <Btn icon={PlayIcon} className={k.press} style={at(3)} spot="play">
            {L(lang, "Essayer", "Try it")}
          </Btn>
        </span>
        <Btn icon={TourIcon} className={k.in} style={at(2.6)}>
          {L(lang, "La visite", "The tour")}
        </Btn>
      </span>
    </div>
  );
}

export const welcomeScenes: Record<string, SceneDef> = {
  "welcome-intro": { draw: Intro },
  "welcome-looks": { draw: Looks, pointer: [{ spot: "dark", at: 2.2 }, { spot: "menu", at: 4 }], beats: 7 },
  "welcome-level": { draw: Level, pointer: [{ spot: "b1", at: 3.4 }], beats: 6 },
  "welcome-plan": { draw: Plan },
  "welcome-ai": { draw: Connect },
  "welcome-start": { draw: Start, pointer: [{ spot: "play", at: 2.8 }], beats: 5 },
};
