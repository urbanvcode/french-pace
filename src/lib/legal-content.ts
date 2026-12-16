// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
/**
 * Conditions d'utilisation and Confidentialité, in French and English. The app's pages
 * (/conditions, /confidentialite) and the repository's TERMS.md and PRIVACY.md say the same thing:
 * `npm run legal:docs` writes the two Markdown files from this one source.
 *
 * Plain words, written for this project. It names no governing law, by the maker's choice.
 */
export type LegalText = { fr: string; en: string };
export type LegalSection = { id: string; title: LegalText; body: LegalText[]; list?: LegalText[] };
export type LegalDoc = {
  slug: "conditions" | "confidentialite";
  file: "TERMS.md" | "PRIVACY.md";
  title: LegalText;
  lead: LegalText;
  /** The short line on Aide's tile. */
  line: LegalText;
  updated: LegalText;
  sections: LegalSection[];
};

const T = (fr: string, en: string): LegalText => ({ fr, en });

const UPDATED = T("Mis à jour le 16 décembre 2026", "Last updated 16 December 2026");

export const terms: LegalDoc = {
  slug: "conditions",
  file: "TERMS.md",
  title: T("Conditions d'utilisation", "Terms of Service"),
  line: T("Les règles d'utilisation", "The rules of use"),
  lead: T(
    "Les règles simples pour utiliser FrenchPace, une application gratuite qui fonctionne sur votre ordinateur.",
    "The plain rules for using FrenchPace, a free app that runs on your own computer.",
  ),
  updated: UPDATED,
  sections: [
    {
      id: "what",
      title: T("Ce qu'est FrenchPace", "What FrenchPace is"),
      body: [
        T(
          "FrenchPace est une application gratuite pour apprendre le français et préparer le TCF et le TEF. Elle est faite par urbanvcode et fonctionne entièrement sur votre ordinateur : il n'y a ni compte FrenchPace, ni serveur FrenchPace, ni abonnement.",
          "FrenchPace is a free app for learning French and preparing for the TCF and TEF. It is made by urbanvcode and runs entirely on your computer: there is no FrenchPace account, no FrenchPace server and no subscription.",
        ),
        T(
          "En installant ou en utilisant FrenchPace, vous acceptez ces conditions. Si vous ne les acceptez pas, n'utilisez pas l'application.",
          "By installing or using FrenchPace you accept these terms. If you do not accept them, do not use the app.",
        ),
      ],
    },
    {
      id: "age",
      title: T("Qui peut l'utiliser", "Who may use it"),
      body: [
        T(
          "Vous devez avoir au moins 13 ans. Entre 13 et 18 ans, utilisez FrenchPace avec l'accord d'un parent ou d'un tuteur. Les services d'IA et de voix que vous connectez ont leurs propres règles d'âge, que vous devez aussi respecter.",
          "You must be at least 13. Between 13 and 18, use FrenchPace with the permission of a parent or guardian. The AI and voice services you connect have their own age rules, which you must also follow.",
        ),
      ],
    },
    {
      id: "licence",
      title: T("La licence", "The licence"),
      body: [
        T(
          "Le code de FrenchPace est publié sous la licence PolyForm Noncommercial 1.0.0. Vous pouvez l'utiliser, l'étudier et le modifier pour vos études, la recherche, l'enseignement ou un usage personnel.",
          "FrenchPace's code is published under the PolyForm Noncommercial License 1.0.0. You may use, study and change it for your own study, research, teaching or personal use.",
        ),
      ],
      list: [
        T(
          "Pas d'usage commercial sans l'accord écrit d'urbanvcode : ni vente, ni service payant ou financé par la publicité, ni intégration dans un produit commercial.",
          "No commercial use without written permission from urbanvcode: no selling it, no paid or ad-funded service, no bundling it in a commercial product.",
        ),
        T(
          "Gardez le fichier LICENSE et la mention « Required Notice » quand vous copiez le code.",
          "Keep the LICENSE file and the « Required Notice » line when you copy the code.",
        ),
        T(
          "Une copie modifiée ne doit pas se présenter comme le FrenchPace officiel ni comme une œuvre d'urbanvcode.",
          "A changed copy must not present itself as the official FrenchPace or as made by urbanvcode.",
        ),
      ],
    },
    {
      id: "services",
      title: T("Vos services d'IA et de voix", "Your AI and voice services"),
      body: [
        T(
          "FrenchPace ne fournit ni IA ni crédits. Vous connectez vos propres comptes ou clés (par exemple ChatGPT avec Codex, Gemini, Claude, OpenRouter ou ElevenLabs). Leurs conditions, leurs tarifs et leurs limites s'appliquent, et vous êtes responsable de vos clés et de ce que vous dépensez chez eux.",
          "FrenchPace provides no AI and no credits. You connect your own accounts or keys (for example ChatGPT with Codex, Gemini, Claude, OpenRouter or ElevenLabs). Their terms, prices and limits apply, and you are responsible for your keys and for what you spend with them.",
        ),
        T(
          "FrenchPace affiche les coûts qu'il peut connaître avant une dépense, mais c'est le service lui-même qui facture : vérifiez votre compte chez lui.",
          "FrenchPace shows the costs it can know before you spend, but the service itself does the billing: check your account with it.",
        ),
      ],
    },
    {
      id: "ai",
      title: T("Le contenu créé par l'IA", "Content made by AI"),
      body: [
        T(
          "Les leçons, activités, corrections, traductions, explications et niveaux estimés sont créés par une IA puis relus automatiquement. Ils peuvent malgré tout contenir des erreurs. Servez-vous-en pour apprendre, et vérifiez ce qui compte vraiment.",
          "Lessons, activities, corrections, translations, explanations and estimated levels are made by AI and then checked automatically. They can still contain mistakes. Use them to learn, and check what really matters.",
        ),
      ],
    },
    {
      id: "exams",
      title: T("Les examens", "The exams"),
      body: [
        T(
          "TCF et TEF sont des marques de leurs propriétaires. Les scores, niveaux CECR et équivalences NCLC ou CLB que montre FrenchPace sont des estimations pour vous entraîner, pas des résultats officiels, et ne garantissent aucun résultat à l'examen.",
          "TCF and TEF are trademarks of their owners. The scores, CEFR levels and NCLC or CLB equivalents FrenchPace shows are estimates to help you practise, not official results, and do not promise any exam result.",
        ),
      ],
    },
    {
      id: "content",
      title: T("Votre contenu", "Your content"),
      body: [
        T(
          "Ce que vous créez ou importez dans FrenchPace reste à vous et reste sur votre ordinateur. Si vous importez des textes, de l'audio ou des vidéos, assurez-vous d'avoir le droit de les utiliser.",
          "What you create or bring into FrenchPace stays yours and stays on your computer. If you bring in texts, audio or videos, make sure you have the right to use them.",
        ),
        T(
          "Les voix, les modèles d'IA, les polices, les bibliothèques et les articles d'actualité appartiennent à leurs auteurs et suivent leurs propres licences (voir THIRD-PARTY-NOTICES.md).",
          "Voices, AI models, fonts, libraries and news articles belong to their authors and follow their own licences (see THIRD-PARTY-NOTICES.md).",
        ),
      ],
    },
    {
      id: "warranty",
      title: T("Sans garantie", "No warranty"),
      body: [
        T(
          "FrenchPace est fourni gratuitement, « tel quel », sans garantie d'aucune sorte. Faites des sauvegardes de vos données (Réglages › Données).",
          "FrenchPace is provided free of charge, « as is », with no warranty of any kind. Keep backups of your data (Réglages › Données).",
        ),
        T(
          "Dans toute la mesure permise par la loi, urbanvcode n'est pas responsable des pertes de données, des frais facturés par les services que vous connectez, ni de vos résultats aux examens.",
          "To the fullest extent the law allows, urbanvcode is not responsible for lost data, charges from the services you connect, or your exam results.",
        ),
      ],
    },
    {
      id: "changes",
      title: T("Changements et contact", "Changes and contact"),
      body: [
        T(
          "Ces conditions peuvent changer avec une nouvelle version ; le journal des modifications le signale. Pour une question, ouvrez une issue sur GitHub. Pour un problème de sécurité, utilisez le signalement privé décrit dans SECURITY.md.",
          "These terms may change with a new version; the changelog says so. For a question, open an issue on GitHub. For a security problem, use the private report described in SECURITY.md.",
        ),
      ],
    },
  ],
};

export const privacy: LegalDoc = {
  slug: "confidentialite",
  file: "PRIVACY.md",
  title: T("Confidentialité", "Privacy Policy"),
  line: T("Ce qui reste chez vous", "What stays on your computer"),
  lead: T(
    "FrenchPace fonctionne sur votre ordinateur. Il n'y a ni compte, ni serveur FrenchPace, ni suivi, ni statistiques : rien de ce que vous faites n'est envoyé à son auteur.",
    "FrenchPace runs on your own computer. There is no FrenchPace account, no FrenchPace server, and no tracking or analytics: nothing you do is sent to its maker.",
  ),
  updated: UPDATED,
  sections: [
    {
      id: "stays",
      title: T("Ce qui reste sur votre ordinateur", "What stays on your computer"),
      body: [
        T(
          "Tout ce que vous créez et tout ce que FrenchPace apprend de votre travail : vos mots, leçons, activités, réponses, progrès, réglages, l'audio créé et les clés que vous saisissez.",
          "Everything you create and everything FrenchPace learns about your study: your words, lessons, activities, answers, progress, settings, generated audio, and the keys you enter.",
        ),
      ],
      list: [
        T("Installé avec Setup.exe ou l'installation en une ligne : %LOCALAPPDATA%\\FrenchPace", "Installed with Setup.exe or the one-line installer: %LOCALAPPDATA%\\FrenchPace"),
        T("Version portable (zip) ou FrenchPace-Install.cmd : le dossier data dans le dossier FrenchPace", "Portable zip or FrenchPace-Install.cmd: the data folder inside the FrenchPace folder"),
        T("macOS et Linux : ~/.local/share/frenchpace/data", "macOS and Linux install script: ~/.local/share/frenchpace/data"),
        T("Depuis le code source : data/ et prisma/dev.db dans le dossier du projet", "From source: data/ and prisma/dev.db in the project folder"),
      ],
    },
    {
      id: "keys",
      title: T("Vos clés", "Your keys"),
      body: [
        T(
          "Vos clés sont enregistrées en clair dans le fichier .env.local de ce dossier, lisible par votre compte Windows, macOS ou Linux. Le serveur de FrenchPace n'écoute que 127.0.0.1 : les autres ordinateurs de votre réseau ne peuvent pas l'ouvrir.",
          "Your keys are stored in plain text in .env.local in that folder, readable by your user account. FrenchPace's server only listens on 127.0.0.1, so other computers on your network cannot open it.",
        ),
      ],
    },
    {
      id: "leaves",
      title: T("Ce qui quitte votre ordinateur, seulement quand vous l'utilisez", "What leaves your computer, and only when you use it"),
      body: [],
      list: [
        T(
          "Quand vous créez ou vérifiez quelque chose avec l'IA : la demande (le texte à analyser, le sujet d'une activité…) part vers le service d'IA que vous avez connecté, selon ses propres règles de confidentialité.",
          "When you create or check something with AI: the request (the text to analyse, the topic of an activity…) goes to the AI service you connected, under its own privacy terms.",
        ),
        T(
          "Quand vous écoutez les voix Edge gratuites : le texte français à lire part vers le service de lecture en ligne de Microsoft.",
          "When you listen to the free Edge voices: the French text to read goes to Microsoft's online read-aloud service.",
        ),
        T(
          "Quand vous utilisez les voix ElevenLabs avec votre clé : le texte à lire part vers ElevenLabs.",
          "When you use ElevenLabs voices with your own key: the text to read goes to ElevenLabs.",
        ),
        T(
          "Quand vous ouvrez Actualités faciles : des requêtes ordinaires vers les sites d'actualité qu'elle lit.",
          "When you open Actualités faciles: ordinary requests to the news sites it reads.",
        ),
        T(
          "Une fois par jour, sauf si vous le désactivez (Aide, Mises à jour) : une demande à GitHub du dernier numéro de version, sans aucune donnée sur vous ni sur votre travail.",
          "Once a day, unless you turn it off (Aide, Mises à jour): a request to GitHub for the latest version number, with no data about you or your study.",
        ),
        T(
          "Quand vous signalez un problème puis l'envoyez sur GitHub : seulement le rapport que vous avez lu et approuvé (version, système, erreurs récentes), sous votre propre compte GitHub. Les clés, adresses e-mail, noms de dossiers et vos textes en sont retirés avant.",
          "When you report a problem and then submit it on GitHub: only the report you read and approved (version, system, recent errors), under your own GitHub account. Keys, emails, folder names and your own texts are removed first.",
        ),
      ],
    },
    {
      id: "never",
      title: T("Ce que FrenchPace ne fait jamais", "What FrenchPace never does"),
      body: [
        T(
          "FrenchPace n'envoie rien à GitHub de lui-même : un signalement s'ouvre dans votre navigateur, et rien n'est publié tant que vous ne l'envoyez pas. Il n'y a ni publicité, ni cookies de suivi, ni vente de données.",
          "FrenchPace never sends anything to GitHub by itself: a report opens in your browser, and nothing is posted until you submit it there. There are no ads, no tracking cookies and no selling of data.",
        ),
      ],
    },
    {
      id: "delete",
      title: T("Supprimer vos données", "Deleting your data"),
      body: [
        T(
          "Désinstaller FrenchPace laisse vos données en place, pour qu'une réinstallation reprenne où vous en étiez. Pour les supprimer, effacez le dossier indiqué plus haut. Réglages › Données permet d'abord d'en faire une sauvegarde.",
          "Uninstalling FrenchPace leaves your data in place, so a reinstall picks up where you left off. To remove it, delete the folder listed above. Réglages › Données can export a backup first.",
        ),
      ],
    },
    {
      id: "children",
      title: T("Les plus jeunes", "Younger users"),
      body: [
        T(
          "FrenchPace est destiné aux personnes de 13 ans et plus ; entre 13 et 18 ans, avec l'accord d'un parent ou d'un tuteur. Comme rien n'est envoyé à son auteur, FrenchPace ne recueille de données sur personne, enfant ou adulte.",
          "FrenchPace is meant for people aged 13 and over; between 13 and 18, with a parent's or guardian's permission. Since nothing is sent to its maker, FrenchPace collects no data about anyone, child or adult.",
        ),
      ],
    },
    {
      id: "questions",
      title: T("Questions", "Questions"),
      body: [
        T(
          "Ouvrez une issue sur GitHub. Pour tout ce qui est sensible, utilisez le signalement privé décrit dans SECURITY.md.",
          "Open an issue on GitHub. For anything sensitive, use the private report described in SECURITY.md.",
        ),
      ],
    },
  ],
};

export const legalDocs = [terms, privacy];

/** The Markdown file for GitHub, in English with the French below, from the same text. */
export function legalMarkdown(doc: LegalDoc): string {
  const part = (lang: "en" | "fr", level: number) => {
    const h = "#".repeat(level);
    const out = [`${h} ${doc.title[lang]}`, "", `_${doc.updated[lang]}_`, "", doc.lead[lang]];
    for (const section of doc.sections) {
      out.push("", `${h}# ${section.title[lang]}`);
      for (const paragraph of section.body) out.push("", paragraph[lang]);
      if (section.list?.length) {
        out.push("");
        for (const item of section.list) out.push(`- ${item[lang]}`);
      }
    }
    return out.join("\n");
  };
  return [
    "<!-- Written by `npm run legal:docs` from src/lib/legal-content.ts: edit that file, not this one. -->",
    "",
    part("en", 1),
    "",
    "---",
    "",
    '<details lang="fr"><summary>Version française</summary>',
    "",
    part("fr", 2),
    "",
    "</details>",
    "",
  ].join("\n");
}
