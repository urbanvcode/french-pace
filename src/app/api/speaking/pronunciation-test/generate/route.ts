import { withAIQueue } from "@/lib/ai/request-queue";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { parseJson, cefr } from "@/lib/schemas";
import { failure, jsonBody } from "@/lib/http";

const testSchema = z.object({
  title: z.string().trim().min(3),
  targetSound: z.string().trim(),
  ipa: z.string().trim(),
  frenchText: z.string().trim().min(5),
  englishTranslation: z.string().trim().min(3),
  phoneticExplanation: z.string().trim().min(10),
  difficultyLevel: cefr,
  keyFocusWords: z.array(z.string().trim()).min(1),
  articulatoryTip: z.string().trim(),
});

async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        type: z
          .enum([
            "shadowing",
            "virelangue",
            "liaison",
            "minimal_pair",
            "custom",
          ])
          .default("shadowing"),
        level: cefr.default("B2"),
        targetSound: z.string().trim().optional(),
        theme: z.string().trim().optional(),
        provider: z.enum(providers).default("gemini"),
      })
      .parse(await jsonBody(req));

    const prompt = `Tu es un phonéticien et acousticien expert du français langue étrangère (FLE).
Génère un exercice audio de répétition et de prononciation ultra-ciblé ("Listen & Repeat / Shadowing").

Type d'exercice : ${b.type}
Niveau CECRL visé : ${b.level}
${b.targetSound ? `Son phonétique ciblé : ${b.targetSound}` : ""}
${b.theme ? `Thème contextuel : ${b.theme}` : ""}

Directives selon le type :
- "virelangue" : Un virelangue français original ou astucieux, rythmé, travaillant l'agilité articulatoire (ex: sons [s]/[ʃ], [k]/[t], [p]/[b]).
- "liaison" : Une phrase naturelle contenant à la fois des liaisons obligatoires (ex: "un_accord", "les_enfants") et des liaisons interdites (ex: après "et", nom singulier + adjectif).
- "minimal_pair" : Une phrase contrastant deux sons proches qui posent problème aux apprenants (ex: [u] comme dans "roue" vs [y] comme dans "rue", [e] vs [ɛ], [s] vs [z], voyelles nasales [ɑ̃]/[ɛ̃]/[ɔ̃]).
- "shadowing" : Une phrase élégante, moderne et rythmée tirée du français quotidien ou des médias francophones pour pratiquer le débit et l'intonation naturelle.
- "custom" : Un exercice ciblé sur le son et la thématique demandés.

Fournis une réponse JSON contenant :
1. title : Titre court de l'exercice (ex: "Maîtriser le contraste [u] / [y]").
2. targetSound : Le son ou phénomène étudié (ex: "[y] vs [u]").
3. ipa : La transcription en Alphabet Phonétique International (API) de la phrase ou des mots clés.
4. frenchText : La phrase en français que l'apprenant doit écouter puis répéter à voix haute (entre 8 et 20 mots).
5. englishTranslation : La traduction fidèle en anglais.
6. phoneticExplanation : Explication claire et anatomique sur la position des lèvres, de la langue et du souffle pour réussir ce son.
7. difficultyLevel : Le niveau "${b.level}".
8. keyFocusWords : Liste des 2 à 4 mots de la phrase où se concentre la difficulté phonétique.
9. articulatoryTip : Un conseil imagé et pratique pour réussir immédiatement (ex: "Arrondissez les lèvres comme pour siffler, mais gardez la langue en avant").

Réponds UNIQUEMENT par un objet JSON valide.`;

    const raw = await generate(b.provider, prompt, { feature: "pronunciation-test", json: true });
    const parsed = testSchema.parse(parseJson(raw));

    return Response.json({
      success: true,
      test: {
        id: `ai-test-${Date.now()}`,
        ...parsed,
        type: b.type,
      },
    });
  } catch (error) {
    console.error("[Pronunciation Test Generation Error]", error);
    return failure(error);
  }
}

export const POST = withAIQueue("Expression orale", queuedPOST);
