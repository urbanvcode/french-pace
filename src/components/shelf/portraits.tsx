// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { ReactNode } from "react";

/*
 * The pictures and backdrops of « Vous ». Some are drawn in code with the app's own colours, so they follow light and dark
 * and cost nothing. Two collections here: abstract art and French places. The painted styles join
 * as further collections. Each picture is a full square; whoever shows it cuts the circle.
 */
const BLUE = "var(--tint-flag-a)";
const RED = "var(--tint-flag-b)";
const VIOLET = "var(--skill-grammar)";
const PINK = "var(--skill-vocabulary)";
const TEAL = "var(--skill-reading)";
const CLAY = "var(--skill-writing)";
const PLUM = "var(--skill-speaking)";
const PAPER = "var(--surface-card)";
const wash = (tone: string, amount: number) => `color-mix(in srgb, ${tone} ${amount}%, var(--surface-card))`;
const Art = ({ ground, children }: { ground: string; children: ReactNode }) => (
  <svg viewBox="0 0 100 100" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <rect width={100} height={100} fill={ground} />
    {children}
  </svg>
);

export type ArtId = string;
export type Rule = { kind: "free" } | { kind: "days" | "streak" | "hours"; count: number };
const DRAWN: Record<ArtId, { fr: string; en: string; rule: Rule; draw: ReactNode }> = {
  arcs: {
    fr: "Arcs", en: "Arches", rule: { kind: "free" },
    draw: (
      <Art ground={wash(CLAY, 14)}>
        {[[44, RED], [33, wash(RED, 45)], [22, PAPER], [11, BLUE]].map(([radius, tone]) => <path key={radius} d={`M${50 - Number(radius)} 100V62a${radius} ${radius} 0 0 1 ${Number(radius) * 2} 0v38Z`} fill={String(tone)} />)}
      </Art>
    ),
  },
  eclipse: {
    fr: "Éclipse", en: "Eclipse", rule: { kind: "free" },
    draw: (
      <Art ground={wash(BLUE, 16)}>
        <circle cx={40} cy={44} r={30} fill={RED} />
        <circle cx={62} cy={58} r={30} fill={BLUE} />
        <path d="M66.700 30.300A30 30 0 0 1 35.300 71.700 30 30 0 0 1 66.700 30.300Z" fill={wash(PLUM, 45)} />
      </Art>
    ),
  },
  carreaux: {
    fr: "Carreaux", en: "Tiles", rule: { kind: "free" },
    draw: (
      <Art ground={wash(VIOLET, 12)}>
        <path d="M0 0h50A50 50 0 0 1 0 50Z" fill={BLUE} />
        <path d="M100 0v50A50 50 0 0 1 50 0Z" fill={wash(PINK, 50)} />
        <circle cx={25} cy={75} r={25} fill={RED} />
        <path d="M50 100V50a50 50 0 0 1 50 50Z" fill={VIOLET} />
      </Art>
    ),
  },
  vagues: {
    fr: "Vagues", en: "Waves", rule: { kind: "free" },
    draw: (
      <Art ground={wash(TEAL, 12)}>
        <circle cx={70} cy={28} r={13} fill={RED} />
        {[42, 56, 70, 84].map((top, index) => <path key={top} d={`M0 ${top}c17-14 33-14 50 0s33 14 50 0v60H0Z`} fill={wash(BLUE, 30 + index * 23)} />)}
      </Art>
    ),
  },
  collines: {
    fr: "Collines", en: "Hills", rule: { kind: "days", count: 10 },
    draw: (
      <Art ground={wash(CLAY, 20)}>
        <circle cx={34} cy={36} r={17} fill={CLAY} />
        <path d="M0 74C22 46 44 46 64 66S92 78 100 70v30H0Z" fill={wash(PLUM, 50)} />
        <path d="M0 88c26-20 58-22 100-2v14H0Z" fill={PLUM} />
      </Art>
    ),
  },
  petales: {
    fr: "Pétales", en: "Petals", rule: { kind: "days", count: 25 },
    draw: (
      <Art ground={wash(PINK, 12)}>
        {[0, 60, 120, 180, 240, 300].map((turn) => <path key={turn} d="M50 50C36 36 36 16 50 8c14 8 14 28 0 42Z" fill={turn % 120 ? PINK : wash(PINK, 50)} transform={`rotate(${turn} 50 50)`} />)}
        <circle cx={50} cy={50} r={8} fill={PAPER} />
      </Art>
    ),
  },
  rythme: {
    fr: "Rythme", en: "Rhythm", rule: { kind: "streak", count: 14 },
    draw: (
      <Art ground={BLUE}>
        {[34, 58, 82, 46, 70, 26].map((height, index) => <rect key={index} x={13 + index * 13} y={50 - height / 2} width={8} height={height} rx={4} fill={index % 3 === 2 ? RED : wash(BLUE, 18)} />)}
      </Art>
    ),
  },
  cible: {
    fr: "Horizon", en: "Horizon", rule: { kind: "streak", count: 30 },
    draw: (
      <Art ground={VIOLET}>
        <circle cx={50} cy={56} r={32} fill={wash(VIOLET, 35)} />
        <circle cx={50} cy={56} r={20} fill={PAPER} />
        <path d="M0 58h100v42H0Z" fill={wash(VIOLET, 88)} />
        {[66, 76, 86].map((top, index) => <rect key={top} x={26 + index * 7} y={top} width={48 - index * 14} height={4} rx={2} fill={wash(VIOLET, 30)} />)}
      </Art>
    ),
  },
  seine: {
    fr: "Un pont sur la Seine", en: "A bridge over the Seine", rule: { kind: "free" },
    draw: (
      <Art ground={wash(PINK, 18)}>
        <circle cx={74} cy={26} r={10} fill={RED} />
        <path d="M0 48h100v12H0Z" fill={PLUM} />
        <path d="M0 60h100v18H88a13 13 0 0 0-26 0H38a13 13 0 0 0-26 0H0Z" fill={wash(PLUM, 65)} />
        <path d="M0 78h100v22H0Z" fill={BLUE} />
        {[84, 91].map((top) => <path key={top} d={`M10 ${top}h26M52 ${top + 2}h34`} stroke={wash(BLUE, 40)} strokeWidth={3} strokeLinecap="round" />)}
      </Art>
    ),
  },
  toits: {
    fr: "Les toits de Paris", en: "Paris rooftops", rule: { kind: "free" },
    draw: (
      <Art ground={wash(BLUE, 22)}>
        <circle cx={24} cy={24} r={9} fill={PAPER} />
        <path d="M0 52 14 40h30l12 12v48H0Z" fill={wash(BLUE, 70)} />
        <path d="M46 64 60 50h28l12 14v36H46Z" fill={BLUE} />
        <path d="M18 40V28h7v12M70 50V36h8v14" fill={CLAY} />
        {[8, 26, 58, 78].map((left, index) => <rect key={left} x={left} y={index < 2 ? 64 : 76} width={9} height={14} rx={4} fill={wash(CLAY, 45)} />)}
      </Art>
    ),
  },
  mont: {
    fr: "Le Mont-Saint-Michel", en: "Mont-Saint-Michel", rule: { kind: "days", count: 20 },
    draw: (
      <Art ground={wash(CLAY, 24)}>
        <path d="M50 10 54 34h-8Z" fill={VIOLET} />
        <path d="M42 34h16l4 14H38ZM32 48h36l6 14H26ZM18 62h64l8 14H10Z" fill={VIOLET} />
        <path d="M32 48h36l2 5H30ZM18 62h64l3 5H15Z" fill={wash(VIOLET, 60)} />
        <path d="M0 76h100v24H0Z" fill={wash(TEAL, 55)} />
        <path d="M30 86h40M42 92h16" stroke={PAPER} strokeWidth={3} strokeLinecap="round" />
      </Art>
    ),
  },
  alpes: {
    fr: "Les Alpes", en: "The Alps", rule: { kind: "days", count: 40 },
    draw: (
      <Art ground={wash(TEAL, 20)}>
        <path d="M-6 100 34 28l40 72Z" fill={wash(BLUE, 60)} />
        <path d="M34 28 46 50l-7 5-6-6-6 7-6-5Z" fill={PAPER} />
        <path d="M34 100 70 40l36 60Z" fill={BLUE} />
        <path d="m70 40 11 18-6 4-5-5-6 6-5-4Z" fill={PAPER} />
        <path d="M0 90c30-10 60-8 100 0v10H0Z" fill={TEAL} />
      </Art>
    ),
  },
  lavande: {
    fr: "Un champ de lavande", en: "A lavender field", rule: { kind: "days", count: 60 },
    draw: (
      <Art ground={wash(CLAY, 22)}>
        <circle cx={68} cy={26} r={12} fill={CLAY} />
        <path d="M0 46h100v54H0Z" fill={wash(VIOLET, 40)} />
        {[-60, -28, 0, 28, 60].map((lean) => <path key={lean} d={`M${50 + lean * 0.22 - 1} 46h2L${50 + lean * 1.5 + 10} 100H${50 + lean * 1.5 - 10}Z`} fill={VIOLET} />)}
      </Art>
    ),
  },
  phare: {
    fr: "Un phare breton", en: "A Breton lighthouse", rule: { kind: "streak", count: 21 },
    draw: (
      <Art ground={BLUE}>
        <path d="M50 30-10 8v34ZM50 30 110 8v34Z" fill={wash(BLUE, 62)} />
        <path d="M43 36h14l5 48H38Z" fill={PAPER} />
        <path d="M42 48h16l1 11H41ZM40 70h20l1.500 14h-23Z" fill={RED} />
        <path d="M43 22h14v14H43ZM41 22l9-8 9 8Z" fill={RED} />
        <path d="M0 84c20-9 34 2 50-2s34-6 50 2v16H0Z" fill={wash(TEAL, 70)} />
      </Art>
    ),
  },
};
/** Painted pictures, made for FrenchPace (public/portraits). */
const PAINTED: [string, string, string, string, Rule][] = [
  ["gouache-renard", "Le renard à l’écharpe", "Fox in a scarf", "/portraits/gouache/renard.webp", { kind: "free" }],
  ["gouache-lievre", "Le lièvre", "The hare", "/portraits/gouache/lievre.webp", { kind: "free" }],
  ["gouache-heron", "Le héron", "The heron", "/portraits/gouache/heron.webp", { kind: "days", count: 10 }],
  ["gouache-blaireau", "Le blaireau à la marguerite", "Badger with a daisy", "/portraits/gouache/blaireau.webp", { kind: "days", count: 20 }],
  ["gouache-herisson", "Le hérisson à la pomme", "Hedgehog with an apple", "/portraits/gouache/herisson.webp", { kind: "free" }],
  ["gouache-chat-noir", "Le chat noir", "The black cat", "/portraits/gouache/chat-noir.webp", { kind: "days", count: 5 }],
  ["gouache-loutre", "La loutre", "The sea otter", "/portraits/gouache/loutre.webp", { kind: "days", count: 35 }],
  ["gouache-pieuvre", "La pieuvre", "The octopus", "/portraits/gouache/pieuvre.webp", { kind: "days", count: 60 }],
  ["gouache-cerf-en-fleurs", "Le cerf en fleurs", "The blossom stag", "/portraits/gouache/cerf-en-fleurs.webp", { kind: "days", count: 100 }],
  ["portraits-apiculteur", "L’apiculteur", "The beekeeper", "/portraits/portraits/apiculteur.webp", { kind: "free" }],
  ["portraits-boulangere", "La boulangère", "The baker", "/portraits/portraits/boulangere.webp", { kind: "free" }],
  ["portraits-casque", "Le garçon au casque", "Boy with headphones", "/portraits/portraits/casque.webp", { kind: "free" }],
  ["portraits-violoniste", "La violoniste", "The violinist", "/portraits/portraits/violoniste.webp", { kind: "hours", count: 10 }],
  ["portraits-botaniste", "Le botaniste", "The botanist", "/portraits/portraits/botaniste.webp", { kind: "hours", count: 3 }],
  ["portraits-gardienne-du-phare", "La gardienne du phare", "The lighthouse keeper", "/portraits/portraits/gardienne-du-phare.webp", { kind: "hours", count: 6 }],
  ["portraits-scaphandriere", "La scaphandrière", "The deep-sea diver", "/portraits/portraits/scaphandriere.webp", { kind: "hours", count: 20 }],
  ["portraits-astronome", "L’astronome", "The astronomer", "/portraits/portraits/astronome.webp", { kind: "hours", count: 35 }],
  ["portraits-bal-masque", "Le bal masqué", "The masked ball", "/portraits/portraits/bal-masque.webp", { kind: "hours", count: 50 }],
  ["clay-escargot", "L’escargot et sa maison", "Snail with a house", "/portraits/clay/escargot.webp", { kind: "free" }],
  ["clay-boulanger", "Le boulanger", "The baker with a loaf", "/portraits/clay/boulanger.webp", { kind: "free" }],
  ["clay-baleine", "La baleine et la barque", "Whale with a boat", "/portraits/clay/baleine.webp", { kind: "free" }],
  ["clay-mamie-trottinette", "Mamie à trottinette", "Granny on a scooter", "/portraits/clay/mamie-trottinette.webp", { kind: "streak", count: 5 }],
  ["clay-ours-en-pyjama", "L’ours en pyjama", "Bear in pyjamas", "/portraits/clay/ours-en-pyjama.webp", { kind: "streak", count: 3 }],
  ["clay-manchot", "Le manchot plongeur", "Diving penguin", "/portraits/clay/manchot.webp", { kind: "streak", count: 7 }],
  ["clay-herisson-jardinier", "Le hérisson jardinier", "Gardener hedgehog", "/portraits/clay/herisson-jardinier.webp", { kind: "streak", count: 14 }],
  ["clay-dragon-au-the", "Le dragon au thé", "Tea dragon", "/portraits/clay/dragon-au-the.webp", { kind: "streak", count: 30 }],
  ["clay-astronaute", "L’astronaute et la lune", "Astronaut with the moon", "/portraits/clay/astronaute.webp", { kind: "streak", count: 60 }],
  ["woodblock-vague", "La vague", "The wave", "/portraits/woodblock/vague.webp", { kind: "days", count: 15 }],
  ["woodblock-mont-rouge", "Le mont rouge", "The red mountain", "/portraits/woodblock/mont-rouge.webp", { kind: "free" }],
  ["woodblock-lune-et-pin", "La lune et le pin", "Moon and pine", "/portraits/woodblock/lune-et-pin.webp", { kind: "free" }],
  ["woodblock-grue", "La grue", "The crane", "/portraits/woodblock/grue.webp", { kind: "days", count: 25 }],
  ["woodblock-carpe", "La carpe", "The carp", "/portraits/woodblock/carpe.webp", { kind: "days", count: 8 }],
  ["woodblock-martin-pecheur", "Le martin-pêcheur", "The kingfisher", "/portraits/woodblock/martin-pecheur.webp", { kind: "free" }],
  ["woodblock-cascade", "La cascade", "The waterfall", "/portraits/woodblock/cascade.webp", { kind: "days", count: 40 }],
  ["woodblock-tigre", "Le tigre", "The tiger", "/portraits/woodblock/tigre.webp", { kind: "days", count: 75 }],
  ["woodblock-dragon-des-mers", "Le dragon des mers", "The sea dragon", "/portraits/woodblock/dragon-des-mers.webp", { kind: "days", count: 120 }],
  ["worlds-phare", "Le phare", "The lighthouse", "/portraits/worlds/phare.webp", { kind: "free" }],
  ["worlds-boulangerie-d-angle", "La boulangerie d’angle", "The corner bakery", "/portraits/worlds/boulangerie-d-angle.webp", { kind: "free" }],
  ["worlds-cabane-dans-l-arbre", "La cabane dans l’arbre", "The treehouse", "/portraits/worlds/cabane-dans-l-arbre.webp", { kind: "free" }],
  ["worlds-observatoire", "L’observatoire", "The observatory", "/portraits/worlds/observatoire.webp", { kind: "hours", count: 8 }],
  ["worlds-train-de-nuit", "Le train de nuit", "The night train", "/portraits/worlds/train-de-nuit.webp", { kind: "hours", count: 15 }],
  ["worlds-chalet-sous-la-neige", "Le chalet sous la neige", "The snowy cabin", "/portraits/worlds/chalet-sous-la-neige.webp", { kind: "hours", count: 4 }],
  ["worlds-oasis", "L’oasis", "The oasis", "/portraits/worlds/oasis.webp", { kind: "hours", count: 25 }],
  ["worlds-montgolfiere-jardin", "La montgolfière-jardin", "The garden balloon", "/portraits/worlds/montgolfiere-jardin.webp", { kind: "hours", count: 40 }],
  ["worlds-chateau-volant", "Le château volant", "The floating castle", "/portraits/worlds/chateau-volant.webp", { kind: "hours", count: 60 }],
  ["wool-hibou", "Le hibou", "The owl", "/portraits/wool/hibou.webp", { kind: "free" }],
  ["wool-champignon", "Le champignon endormi", "The sleepy mushroom", "/portraits/wool/champignon.webp", { kind: "free" }],
  ["wool-mouton", "Le mouton en pull", "Sheep in a jumper", "/portraits/wool/mouton.webp", { kind: "free" }],
  ["wool-lama", "Le lama à pompons", "The pompom llama", "/portraits/wool/lama.webp", { kind: "days", count: 7 }],
  ["wool-paresseux", "Le paresseux", "The sloth", "/portraits/wool/paresseux.webp", { kind: "days", count: 12 }],
  ["wool-morse", "Le morse au bonnet", "Walrus in a hat", "/portraits/wool/morse.webp", { kind: "days", count: 18 }],
  ["wool-yeti", "Le yéti timide", "The shy yeti", "/portraits/wool/yeti.webp", { kind: "days", count: 45 }],
  ["wool-toucan", "Le toucan", "The toucan", "/portraits/wool/toucan.webp", { kind: "days", count: 28 }],
  ["wool-papillon-de-nuit", "Le papillon de nuit", "The jewel moth", "/portraits/wool/papillon-de-nuit.webp", { kind: "days", count: 90 }],
  ["glass-poire", "La poire de verre", "The glass pear", "/portraits/glass/poire.webp", { kind: "free" }],
  ["glass-oiseau-bleu", "L’oiseau bleu", "The blue bird", "/portraits/glass/oiseau-bleu.webp", { kind: "free" }],
  ["glass-coquillage", "Le coquillage", "The seashell", "/portraits/glass/coquillage.webp", { kind: "free" }],
  ["glass-colibri", "Le colibri", "The hummingbird", "/portraits/glass/colibri.webp", { kind: "streak", count: 10 }],
  ["glass-meduse", "La méduse", "The jellyfish", "/portraits/glass/meduse.webp", { kind: "streak", count: 21 }],
  ["glass-poisson-rouge", "Le poisson rouge", "The goldfish", "/portraits/glass/poisson-rouge.webp", { kind: "streak", count: 4 }],
  ["glass-lotus", "Le lotus lumineux", "The glowing lotus", "/portraits/glass/lotus.webp", { kind: "streak", count: 28 }],
  ["glass-comete", "La comète", "The comet", "/portraits/glass/comete.webp", { kind: "streak", count: 45 }],
  ["glass-phenix-de-verre", "Le phénix de verre", "The glass phoenix", "/portraits/glass/phenix-de-verre.webp", { kind: "streak", count: 90 }],
  // The wide ones, for behind the name.
  ["backdrop-clay-village-d-argile", "Le village d’argile", "The clay village", "/portraits/backdrops/village-d-argile.webp", { kind: "free" }],
  ["backdrop-wool-collines-de-laine", "Les collines de laine", "Wool hills", "/portraits/backdrops/collines-de-laine.webp", { kind: "free" }],
  ["backdrop-portraits-cote-apres-l-orage", "La côte après l’orage", "Coast after the storm", "/portraits/backdrops/cote-apres-l-orage.webp", { kind: "hours", count: 15 }],
  ["backdrop-gouache-prairie-a-l-aube", "La prairie à l’aube", "Meadow at dawn", "/portraits/backdrops/prairie-a-l-aube.webp", { kind: "days", count: 30 }],
  ["backdrop-worlds-port-au-crepuscule", "Le port au crépuscule", "Harbour at dusk", "/portraits/backdrops/port-au-crepuscule.webp", { kind: "hours", count: 30 }],
  ["backdrop-glass-jardin-de-verre", "Le jardin de verre", "The glass garden", "/portraits/backdrops/jardin-de-verre.webp", { kind: "streak", count: 35 }],
  ["backdrop-woodblock-baie-au-soleil-rouge", "La baie au soleil rouge", "Red sun bay", "/portraits/backdrops/baie-au-soleil-rouge.webp", { kind: "days", count: 50 }],
];
export const ART: typeof DRAWN = {
  ...DRAWN,
  ...Object.fromEntries(
    PAINTED.map(([id, fr, en, src, rule]) => [
      id,
      {
        fr,
        en,
        rule,
        // Small files of our own, already the right size.
        // eslint-disable-next-line @next/next/no-img-element
        draw: <img src={src} alt="" loading="lazy" decoding="async" />,
      },
    ]),
  ),
};
export const COLLECTIONS: { id: string; fr: string; en: string; ids: ArtId[] }[] = [
  { id: "gouache", fr: "Animaux peints", en: "Painted animals", ids: ["gouache-renard", "gouache-lievre", "gouache-herisson", "gouache-chat-noir", "gouache-heron", "gouache-blaireau", "gouache-loutre", "gouache-pieuvre", "gouache-cerf-en-fleurs"] },
  { id: "portraits", fr: "Portraits à l’huile", en: "Oil portraits", ids: ["portraits-apiculteur", "portraits-boulangere", "portraits-casque", "portraits-botaniste", "portraits-gardienne-du-phare", "portraits-violoniste", "portraits-scaphandriere", "portraits-astronome", "portraits-bal-masque"] },
  { id: "clay", fr: "Figurines en argile", en: "Clay figures", ids: ["clay-escargot", "clay-boulanger", "clay-baleine", "clay-ours-en-pyjama", "clay-mamie-trottinette", "clay-manchot", "clay-herisson-jardinier", "clay-dragon-au-the", "clay-astronaute"] },
  { id: "woodblock", fr: "Estampes", en: "Woodblock prints", ids: ["woodblock-mont-rouge", "woodblock-lune-et-pin", "woodblock-martin-pecheur", "woodblock-carpe", "woodblock-vague", "woodblock-grue", "woodblock-cascade", "woodblock-tigre", "woodblock-dragon-des-mers"] },
  { id: "worlds", fr: "Petits mondes", en: "Tiny worlds", ids: ["worlds-phare", "worlds-boulangerie-d-angle", "worlds-cabane-dans-l-arbre", "worlds-chalet-sous-la-neige", "worlds-observatoire", "worlds-train-de-nuit", "worlds-oasis", "worlds-montgolfiere-jardin", "worlds-chateau-volant"] },
  { id: "wool", fr: "Créatures de laine", en: "Knitted creatures", ids: ["wool-hibou", "wool-champignon", "wool-mouton", "wool-lama", "wool-paresseux", "wool-morse", "wool-toucan", "wool-yeti", "wool-papillon-de-nuit"] },
  { id: "glass", fr: "Verre soufflé", en: "Blown glass", ids: ["glass-poire", "glass-oiseau-bleu", "glass-coquillage", "glass-poisson-rouge", "glass-colibri", "glass-meduse", "glass-lotus", "glass-comete", "glass-phenix-de-verre"] },
  { id: "abstract", fr: "Art abstrait", en: "Abstract art", ids: ["arcs", "eclipse", "carreaux", "vagues", "collines", "petales", "rythme", "cible"] },
  { id: "places", fr: "Lieux de France", en: "French places", ids: ["seine", "toits", "mont", "alpes", "phare", "lavande"] },
];
/** What can stand behind the name: the painted landscapes, then the drawn collections. */
export const BACKDROPS: typeof COLLECTIONS = [{ id: "landscapes", fr: "Paysages peints", en: "Painted landscapes", ids: ["backdrop-clay-village-d-argile", "backdrop-wool-collines-de-laine", "backdrop-portraits-cote-apres-l-orage", "backdrop-gouache-prairie-a-l-aube", "backdrop-worlds-port-au-crepuscule", "backdrop-glass-jardin-de-verre", "backdrop-woodblock-baie-au-soleil-rouge"] }, ...COLLECTIONS.slice(-2)];
