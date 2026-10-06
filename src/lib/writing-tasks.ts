export const writingTasks = [
  {
    type: "audio_linked",
    title: "Take a position",
    words: 150,
    min: 120,
    max: 180,
    instructions:
      "In 120–180 French words, defend your position on the lesson topic. Refer to one concrete detail and use at least three appropriate logical connectors.",
  },
  {
    type: "tcf_task1",
    title: "TCF · Tâche 1",
    words: 90,
    min: 60,
    max: 120,
    instructions:
      "Vous venez de vous installer dans une ville canadienne. Écrivez à un ami pour décrire votre quartier et lui proposer de vous rendre visite. Précisez une date et une activité. 60–120 mots.",
  },
  {
    type: "tcf_task2",
    title: "TCF · Tâche 2",
    words: 135,
    min: 120,
    max: 150,
    instructions:
      "Vous avez participé à une journée sans voiture dans votre ville. Rédigez un article pour le site de votre association : racontez cette expérience et expliquez ce que vous en avez pensé. 120–150 mots.",
  },
  {
    type: "tcf_task3",
    title: "TCF · Tâche 3",
    words: 150,
    min: 120,
    max: 180,
    instructions:
      "Document 1 : « La gratuité des transports réduit les inégalités et encourage les habitants à abandonner leur voiture. » Document 2 : « La gratuité coûte cher ; il vaut mieux investir dans la fréquence et la fiabilité du réseau. » Rédigez un article comparant ces deux points de vue (40–60 mots), puis donnez votre position argumentée (80–120 mots). Total : 120–180 mots.",
  },
  {
    type: "tef_a",
    title: "TEF · Section A",
    words: 100,
    min: 80,
    max: null,
    instructions:
      "25 minutes. Écrivez la suite de cet article, au moins 80 mots : « Hier matin, les habitants d’un immeuble de Montréal ont découvert un jardin installé sur leur toit. Personne ne savait qui était à l’origine de cette initiative… »",
  },
  {
    type: "tef_b",
    title: "TEF · Section B",
    words: 220,
    min: 200,
    max: null,
    instructions:
      "35 minutes. Vous avez lu cette affirmation : « Les centres-villes devraient être entièrement interdits aux voitures. » Écrivez au journal pour exprimer et justifier votre point de vue, avec au moins trois arguments. Au moins 200 mots.",
  },
] as const;
