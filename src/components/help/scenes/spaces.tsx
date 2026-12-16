// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/** Scenes for the spaces of the menu: home, activities, lessons, La Revanche, progress, streak… */
import {
  ActivityIcon,
  AddIcon,
  AudioFileIcon,
  CatchUpIcon,
  ConversationIcon,
  CorrectIcon,
  DepthDetailedIcon,
  DepthFastIcon,
  DepthNormalIcon,
  HintIcon,
  LinkIcon,
  ListenIcon,
  MissionIcon,
  NewsIcon,
  NoteIcon,
  PlanIcon,
  PlayIcon,
  QuestionsIcon,
  RuleIcon,
  SendIcon,
  ShieldIcon,
  SortAscendingIcon,
  StreakIcon,
  TableIcon,
  TodayIcon,
  TrainTaskIcon,
  TutorNavIcon,
  WordIcon,
  iconSize,
} from "@/components/ui/icons";
import { Btn, Card, Cap, Lines, Mark, Pill, at, kit as k, type SceneDef, type SceneProps } from "./kit";
import w from "./spaces.module.css";

const L = (lang: SceneProps["lang"], fr: string, en: string) => (lang === "fr" ? fr : en);

/** Home: the word of the day beside today's list; the first activity starts. */
function Home({ lang }: SceneProps) {
  const today = [
    { skill: "listening", icon: ListenIcon, name: L(lang, "Écoute · À la gare", "Listening · At the station"), min: "15 min" },
    { skill: "grammar", icon: RuleIcon, name: L(lang, "Atelier · le subjonctif", "Workshop · the subjunctive"), min: "10 min" },
    { skill: "vocabulary", icon: WordIcon, name: L(lang, "Révision · 12 mots", "Review · 12 words"), min: "8 min" },
  ];
  return (
    <div className={k.split}>
      <Card className={k.slide} style={at(0, { dx: "calc(-1 * var(--space-6))" })}>
        <Cap>{L(lang, "Mot du jour", "Word of the day")}</Cap>
        <span className={w.dayWord} lang="fr">
          flâner
        </span>
        <span className={k.muted}>{L(lang, "se promener sans but, prendre son temps", "to stroll, taking your time")}</span>
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          <Pill className={k.in} style={at(1.6)} lang="fr">
            se balader
          </Pill>
          <Pill className={k.in} style={at(1.9)} lang="fr">
            se presser
          </Pill>
        </span>
      </Card>
      <Card className={k.slide} style={at(0.6)}>
        <span className={w.cardHead}>
          <Mark icon={TodayIcon} />
          <span className={k.title}>{L(lang, "Aujourd'hui", "Today")}</span>
        </span>
        {today.map((item, i) => (
          <span key={item.name} className={`${w.listRow} ${k.in}`} style={at(1.4 + i * 0.5)}>
            <Mark icon={item.icon} tone={item.skill} />
            <span className={w.grow}>{item.name}</span>
            {i === 0 ? (
              <Btn icon={PlayIcon} className={k.press} style={at(5)} spot="start">
                {L(lang, "Commencer", "Start")}
              </Btn>
            ) : (
              <Cap>{item.min}</Cap>
            )}
          </span>
        ))}
      </Card>
    </div>
  );
}

/** Activities: one filter changes the shelf; a creation asks one thing at a time. */
function Activities({ lang }: SceneProps) {
  const filters = [L(lang, "Aujourd'hui", "Today"), L(lang, "À rattraper", "To catch up"), L(lang, "À venir", "Upcoming"), L(lang, "Validées", "Done")];
  const now = [
    ["listening", ListenIcon],
    ["grammar", RuleIcon],
    ["reading", NoteIcon],
  ] as const;
  const late = [
    ["writing", NoteIcon],
    ["vocabulary", WordIcon],
  ] as const;
  return (
    <div className={k.col}>
      <span className={k.row}>
        {filters.map((filter, i) => (
          <span key={filter} className={w.filter}>
            {i === 0 ? <span className={`${w.filterLit} ${k.inOut}`} style={at(0, { out: 2.6 })} /> : null}
            {i === 1 ? <span className={`${w.filterLit} ${k.in}`} style={at(2.6)} /> : null}
            <span className={w.filterText} data-spot={i === 1 ? "late" : undefined}>
              {i === 1 ? <CatchUpIcon size={iconSize.sm} /> : null}
              {filter}
            </span>
          </span>
        ))}
      </span>
      <span className={w.shelf}>
        <span className={w.shelfSet}>
          {now.map(([skill, icon], i) => (
            <Card key={skill} className={`${w.mini} ${k.inOut}`} style={at(0.4 + i * 0.3, { out: 2.8 })}>
              <Mark icon={icon} tone={skill} />
              <Lines n={2} />
            </Card>
          ))}
        </span>
        <span className={w.shelfSet}>
          {late.map(([skill, icon], i) => (
            <Card key={skill} className={`${w.mini} ${k.in}`} style={at(3.2 + i * 0.3)}>
              <Mark icon={icon} tone={skill} />
              <Lines n={2} />
              <Cap>{L(lang, "Mardi", "Tuesday")}</Cap>
            </Card>
          ))}
        </span>
      </span>
      <span className={k.row}>
        <Btn icon={AddIcon} className={k.press} style={at(5.6)} spot="create">
          {L(lang, "Créer une activité", "Create an activity")}
        </Btn>
        {[L(lang, "Compétence", "Skill"), L(lang, "Sujet", "Topic"), L(lang, "Niveau", "Level"), L(lang, "Durée", "Length")].map((step, i) => (
          <Pill key={step} className={k.pop} style={at(6.4 + i * 0.5)} solid>
            {`${i + 1}. ${step}`}
          </Pill>
        ))}
      </span>
    </div>
  );
}

/** My lessons: one table for everything; sort by level; a new lesson from a link, a file or text. */
function Lessons({ lang }: SceneProps) {
  const before = [
    ["Le passé composé", L(lang, "Leçon", "Lesson"), "B1"],
    ["À la gare", L(lang, "Écoute", "Listening"), "A2"],
    ["Lettre de motivation", L(lang, "Écriture", "Writing"), "B2"],
  ];
  const after = [before[1], before[0], before[2]];
  const rows = (list: string[][]) =>
    list.map((row) => (
      <span key={row[0]} className={w.tableRow}>
        <span lang="fr">{row[0]}</span>
        <span>{row[1]}</span>
        <span>{row[2]}</span>
      </span>
    ));
  return (
    <div className={k.split}>
      <Card className={k.in} style={at(0)}>
        <span className={k.row} style={{ justifyContent: "flex-start" }}>
          {[L(lang, "Tout", "All"), L(lang, "Activités", "Activities"), L(lang, "Leçons", "Lessons"), L(lang, "Séries", "Series")].map((tab, i) => (
            <Pill key={tab} solid={i === 0}>
              {tab}
            </Pill>
          ))}
        </span>
        <span className={`${w.tableRow} ${w.tableHead}`}>
          <span>{L(lang, "Titre", "Title")}</span>
          <span>{L(lang, "Genre", "Kind")}</span>
          <span data-spot="level">
            {L(lang, "Niveau", "Level")} <SortAscendingIcon size={iconSize.xs} className={k.pop} style={at(2.6)} />
          </span>
        </span>
        <span className={w.tableBody}>
          <span className={`${w.tableSet} ${k.out}`} style={at(0, { out: 2.8 })}>
            {rows(before)}
          </span>
          <span className={`${w.tableSet} ${k.in}`} style={at(3)}>
            {rows(after)}
          </span>
        </span>
      </Card>
      <div className={k.col}>
        <Btn icon={AddIcon} className={k.press} style={at(5.4)} spot="new">
          {L(lang, "Nouvelle leçon", "New lesson")}
        </Btn>
        {[
          [LinkIcon, L(lang, "Un lien RFI ou YouTube", "An RFI or YouTube link")],
          [AudioFileIcon, L(lang, "Un fichier audio", "An audio file")],
          [NoteIcon, L(lang, "Un texte collé", "Pasted text")],
        ].map(([Icon, label], i) => (
          <Pill key={i} icon={Icon as typeof LinkIcon} className={k.in} style={at(6.2 + i * 0.4)}>
            {label as string}
          </Pill>
        ))}
      </div>
    </div>
  );
}

/** La Revanche: three mistakes of the day, each beaten once more towards three days. */
function Revanche({ lang }: SceneProps) {
  const mistakes = [
    ["Il faut que tu viens", "viennes"],
    ["Je me souviens de ça", "de cela"],
    ["Elle est allé", "allée"],
  ];
  return (
    <div className={k.col}>
      <span className={w.fan}>
        {mistakes.map(([wrong, right], i) => (
          <Card key={wrong} className={`${w.fanCard} ${k.drop}`} style={{ ...at(0.4 + i * 0.5), ["--i" as string]: i - 1 }}>
            <span className={w.wrong} lang="fr">
              {wrong}
            </span>
            <span className={w.right} lang="fr">
              <CorrectIcon size={iconSize.sm} /> {right}
            </span>
            <span className={w.days}>
              {[0, 1, 2].map((d) => (
                <span key={d} className={w.day}>
                  {d === 0 ? <span className={`${w.dayOn} ${k.pop}`} style={at(5 + i * 0.5)} /> : null}
                </span>
              ))}
            </span>
          </Card>
        ))}
      </span>
      <span className={k.row}>
        <Btn icon={TrainTaskIcon} className={k.press} style={at(3.6)} spot="go">
          {L(lang, "Commencer la manche", "Start the round")}
        </Btn>
        <Cap className={k.in} style={at(6.5)}>
          {L(lang, "Battue trois jours différents, une erreur s'en va.", "Beaten on three different days, a mistake is gone.")}
        </Cap>
      </span>
    </div>
  );
}

/** My progress: the six skills side by side, validated time against planned. */
function Progress({ lang }: SceneProps) {
  const skills = [
    ["listening", L(lang, "Écoute", "Listening"), 0.72],
    ["reading", L(lang, "Lecture", "Reading"), 0.58],
    ["writing", L(lang, "Écriture", "Writing"), 0.4],
    ["speaking", L(lang, "Oral", "Speaking"), 0.33],
    ["grammar", L(lang, "Grammaire", "Grammar"), 0.8],
    ["vocabulary", L(lang, "Vocabulaire", "Vocabulary"), 0.65],
  ] as const;
  return (
    <Card className={`${k.in} ${w.progress}`} style={at(0)}>
      {skills.map(([skill, name, share], i) => (
        <span key={skill} className={w.skillRow} data-skill={skill}>
          <span className={w.skillName}>{name}</span>
          <span className={w.meter}>
            <span className={k.grow} style={{ ...at(0.8 + i * 0.35, { dur: 2.4 }), width: `${share * 100}%` }} />
          </span>
          <Cap className={k.in} style={at(3 + i * 0.35)}>
            {Math.round(share * 20)} h / 20 h
          </Cap>
        </span>
      ))}
      <span className={k.row} style={{ justifyContent: "flex-start" }}>
        <Pill icon={StreakIcon} className={k.pop} style={at(5.6)}>
          {L(lang, "12 jours", "12 days")}
        </Pill>
        <Pill icon={WordIcon} className={k.pop} style={at(5.9)}>
          {L(lang, "340 mots", "340 words")}
        </Pill>
        <Pill icon={ActivityIcon} className={k.pop} style={at(6.2)}>
          {L(lang, "58 activités", "58 activities")}
        </Pill>
      </span>
    </Card>
  );
}

/** My streak: the week fills, a missed day takes a Shield, the count goes up. */
function Streak({ lang }: SceneProps) {
  const days = L(lang, "L M M J V S D", "M T W T F S S").split(" ");
  return (
    <div className={k.col}>
      <span className={w.streakTop}>
        <Mark icon={StreakIcon} big />
        <span className={w.counter}>
          <span className={`${k.out}`} style={at(0, { out: 6.6 })}>
            12
          </span>
          <span className={k.pop} style={at(6.8)}>
            13
          </span>
        </span>
        <span className={k.title}>{L(lang, "jours de suite", "days in a row")}</span>
      </span>
      <Card className={`${k.in} ${w.week}`} style={at(0.4)}>
        {days.map((day, i) => (
          <span key={i} className={w.weekDay}>
            <Cap>{day}</Cap>
            <span className={w.circle} data-spot={i === 3 ? "miss" : undefined}>
              {i === 3 ? (
                <ShieldIcon size={iconSize.sm} className={k.pop} style={at(4.6)} />
              ) : i < 5 ? (
                <CorrectIcon size={iconSize.sm} className={k.pop} style={at(1 + i * 0.5 + (i > 3 ? 3.5 : 0))} />
              ) : null}
            </span>
          </span>
        ))}
      </Card>
      <Cap className={k.in} style={at(5)}>
        {L(lang, "Jeudi manqué : un Bouclier l'a protégé.", "Thursday missed: a Shield protected it.")}
      </Cap>
    </div>
  );
}

/** Easy news: the day's summary to listen to, an article from original to simplified. */
function News({ lang }: SceneProps) {
  return (
    <div className={k.split}>
      <Card className={k.slide} style={at(0, { dx: "calc(-1 * var(--space-6))" })}>
        <span className={w.cardHead}>
          <Mark icon={NewsIcon} />
          <span className={k.title}>{L(lang, "Le résumé du jour", "Today's summary")}</span>
        </span>
        <Cap>A2–B1</Cap>
        <span className={w.wave}>
          {Array.from({ length: 22 }, (_, i) => (
            <span key={i} className={k.grow} style={{ ...at(1 + i * 0.08, { dur: 0.6 }), height: `${30 + ((i * 37) % 60)}%` }} />
          ))}
        </span>
      </Card>
      <Card className={k.slide} style={at(0.6)}>
        <span className={w.toggle}>
          <span className={w.toggleItem}>
            <span className={`${w.filterLit} ${k.inOut}`} style={at(0.6, { out: 3.4 })} />
            <span className={w.filterText}>{L(lang, "Original", "Original")}</span>
          </span>
          <span className={w.toggleItem} data-spot="simple">
            <span className={`${w.filterLit} ${k.in}`} style={at(3.4)} />
            <span className={w.filterText}>{L(lang, "Simplifié", "Simplified")}</span>
          </span>
        </span>
        <span className={w.articleBody}>
          <span className={`${w.dense} ${k.out}`} style={at(0, { out: 3.6 })} lang="fr">
            Le gouvernement a annoncé mardi un plan d&apos;investissement pluriannuel destiné à moderniser
            l&apos;infrastructure ferroviaire régionale…
          </span>
          <span className={`${w.simple} ${k.in}`} style={at(3.8)} lang="fr">
            Le gouvernement va payer pour de nouveaux trains dans les régions.
          </span>
        </span>
      </Card>
    </div>
  );
}

/** AI tutor: one request in the middle, the answers come out as their own cards. */
function Tutor({ lang }: SceneProps) {
  return (
    <div className={w.tutor}>
      <Card className={`${w.tutorBox} ${k.pop}`} style={at(0)}>
        <span className={w.cardHead}>
          <Mark icon={TutorNavIcon} />
          <span className={w.tutorInput} lang="fr">
            <span className={k.type} style={at(0.8, { dur: 3, steps: 30 })}>
              Un quiz sur le passé composé ?
            </span>
          </span>
          <SendIcon size={iconSize.sm} className={w.send} />
        </span>
        <span className={k.row}>
          <Pill icon={DepthFastIcon}>{L(lang, "Rapide", "Quick")}</Pill>
          <Pill icon={DepthNormalIcon} solid>
            Normal
          </Pill>
          <Pill icon={DepthDetailedIcon}>{L(lang, "Détaillé", "Detailed")}</Pill>
        </span>
      </Card>
      <Card className={`${w.burst} ${w.burstA} ${k.pop}`} style={at(4.2)}>
        <span className={w.cardHead}>
          <QuestionsIcon size={iconSize.sm} className={w.toneIcon} />
          <strong lang="fr">Hier, nous ___ au cinéma.</strong>
        </span>
        <span className={k.row} style={{ justifyContent: "flex-start" }} lang="fr">
          <Pill>sommes allés</Pill>
          <Pill>avons allé</Pill>
        </span>
      </Card>
      <Card className={`${w.burst} ${w.burstB} ${k.pop}`} style={at(4.8)}>
        <span className={w.cardHead}>
          <TableIcon size={iconSize.sm} className={w.toneIcon} />
          <strong>{L(lang, "être ou avoir ?", "être or avoir?")}</strong>
        </span>
        <span className={k.muted} lang="fr">
          aller, venir, partir… → être
        </span>
      </Card>
      <Card className={`${w.burst} ${w.burstC} ${k.pop}`} style={at(5.4)}>
        <Btn icon={PlanIcon}>{L(lang, "Ajouter à mon plan", "Add to my plan")}</Btn>
      </Card>
    </div>
  );
}

/** Daily French: a scene, its lines, your reply picked among three, your challenge ticked. */
function Daily({ lang }: SceneProps) {
  return (
    <div className={k.split}>
      <Card className={k.in} style={at(0)}>
        <span className={w.cardHead}>
          <Mark icon={ConversationIcon} />
          <span className={k.title} lang="fr">
            À la boulangerie
          </span>
        </span>
        <span className={`${w.bubble} ${w.them} ${k.in}`} style={at(1)} lang="fr">
          Bonjour ! Qu&apos;est-ce que je vous sers ?
        </span>
        <span className={`${w.bubble} ${w.me} ${k.in}`} style={at(5.2)} lang="fr">
          Je voudrais deux croissants, s&apos;il vous plaît.
        </span>
        <span className={`${w.bubble} ${w.them} ${k.in}`} style={at(6.6)} lang="fr">
          Avec plaisir. Ce sera tout ?
        </span>
      </Card>
      <div className={k.col}>
        {["Je voudrais deux croissants, s'il vous plaît.", "Donne-moi deux croissants.", "Deux croissant."].map((reply, i) => (
          <span key={reply} className={`${w.replyWrap} ${k.in}`} style={at(2 + i * 0.4)}>
            <span className={`${w.reply} ${i === 0 ? k.press : ""}`} style={at(4.8)} lang="fr" data-spot={i === 0 ? "reply" : undefined}>
              {reply}
            </span>
          </span>
        ))}
        <Pill icon={MissionIcon} className={k.pop} style={at(5.6)} solid>
          {L(lang, "Votre défi : la politesse ✓", "Your challenge: politeness ✓")}
        </Pill>
        <Pill icon={HintIcon} className={k.in} style={at(2.6)}>
          {L(lang, "Un coup de pouce", "A nudge")}
        </Pill>
      </div>
    </div>
  );
}

export const spaceScenes: Record<string, SceneDef> = {
  "tableau-de-bord": { draw: Home, pointer: [{ spot: "start", at: 4.6 }], beats: 7 },
  activites: { draw: Activities, pointer: [{ spot: "late", at: 2.2 }, { spot: "create", at: 5.2 }], beats: 9 },
  "mes-lecons": { draw: Lessons, pointer: [{ spot: "level", at: 2.2 }, { spot: "new", at: 5 }], beats: 8 },
  revanche: { draw: Revanche, pointer: [{ spot: "go", at: 3.2 }], beats: 8 },
  progres: { draw: Progress },
  serie: { draw: Streak, pointer: [{ spot: "miss", at: 4.2 }], beats: 8 },
  actualites: { draw: News, pointer: [{ spot: "simple", at: 3 }], beats: 6 },
  tuteur: { draw: Tutor },
  "daily-french": { draw: Daily, pointer: [{ spot: "reply", at: 4.4 }], beats: 8 },
};

