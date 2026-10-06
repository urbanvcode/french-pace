import { z } from "zod";
import { failure, jsonBody } from "@/lib/http";
import { db } from "@/lib/db";

function cleanWord(w: string): string {
  return w
    .toLowerCase()
    .replace(/[.,/#!$%^&*;:{}=\-_`~()?«»"']/g, "")
    .trim();
}

function levenshtein(a: string, b: string): number {
  const an = a ? a.length : 0;
  const bn = b ? b.length : 0;
  if (an === 0) return bn;
  if (bn === 0) return an;
  const matrix = Array.from({ length: bn + 1 }, () => new Array(an + 1).fill(0));
  for (let i = 0; i <= an; ++i) matrix[0][i] = i;
  for (let i = 0; i <= bn; ++i) matrix[i][0] = i;
  for (let i = 1; i <= bn; ++i) {
    for (let j = 1; j <= an; ++j) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1, // substitution
          matrix[i][j - 1] + 1, // insertion
          matrix[i - 1][j] + 1 // deletion
        );
      }
    }
  }
  return matrix[bn][an];
}

export interface WordAlignment {
  word: string;
  status: "correct" | "approximate" | "missed";
  spokenWord?: string;
  similarity: number;
}

export async function POST(req: Request) {
  try {
    const body = z
      .object({
        referenceText: z.string().trim().min(1),
        transcript: z.string().trim(),
        durationSec: z.number().optional().default(0),
        soundTarget: z.string().optional(),
      })
      .parse(await jsonBody(req));

    const refTokens = body.referenceText.split(/\s+/).filter(Boolean);
    const spokenTokens = body.transcript.split(/\s+/).filter(Boolean);

    // If nothing transcribed
    if (spokenTokens.length === 0) {
      const alignments: WordAlignment[] = refTokens.map((w) => ({
        word: w,
        status: "missed",
        similarity: 0,
      }));
      return Response.json({
        success: true,
        score: 0,
        accuracyScore: 0,
        completionScore: 0,
        alignments,
        feedback: "Aucune parole n'a été détectée. Vérifiez votre micro et réessayez.",
        wordsCorrect: 0,
        wordsTotal: refTokens.length,
      });
    }

    // Sequence alignment algorithm
    let sIdx = 0;
    const alignments: WordAlignment[] = [];
    let correctCount = 0;
    let approxCount = 0;

    for (let rIdx = 0; rIdx < refTokens.length; rIdx++) {
      const refWord = refTokens[rIdx];
      const cleanRef = cleanWord(refWord);

      // Look ahead up to 3 tokens in spoken to find match
      let bestMatchIdx = -1;
      let bestDist = 999;
      const searchEnd = Math.min(spokenTokens.length, sIdx + 4);

      for (let look = sIdx; look < searchEnd; look++) {
        const cleanSpoken = cleanWord(spokenTokens[look]);
        const dist = levenshtein(cleanRef, cleanSpoken);
        if (dist < bestDist) {
          bestDist = dist;
          bestMatchIdx = look;
        }
        if (dist === 0) break;
      }

      const thresholdApprox = Math.max(1, Math.floor(cleanRef.length * 0.4));

      if (bestMatchIdx !== -1 && bestDist === 0) {
        alignments.push({
          word: refWord,
          status: "correct",
          spokenWord: spokenTokens[bestMatchIdx],
          similarity: 1.0,
        });
        correctCount++;
        sIdx = bestMatchIdx + 1;
      } else if (bestMatchIdx !== -1 && bestDist <= thresholdApprox) {
        const sim = Math.max(0.2, (cleanRef.length - bestDist) / Math.max(cleanRef.length, 1));
        alignments.push({
          word: refWord,
          status: "approximate",
          spokenWord: spokenTokens[bestMatchIdx],
          similarity: Math.round(sim * 100) / 100,
        });
        approxCount++;
        sIdx = bestMatchIdx + 1;
      } else {
        alignments.push({
          word: refWord,
          status: "missed",
          similarity: 0,
        });
      }
    }

    const wordsTotal = refTokens.length;
    const accuracyScore = Math.round(
      ((correctCount * 1.0 + approxCount * 0.5) / Math.max(wordsTotal, 1)) * 100
    );
    const completionScore = Math.min(
      100,
      Math.round((spokenTokens.length / Math.max(wordsTotal, 1)) * 100)
    );
    const overallScore = Math.min(100, Math.round(accuracyScore * 0.8 + completionScore * 0.2));

    // Construct constructive feedback
    let feedback = "";
    if (overallScore >= 90) {
      feedback = "Excellente prononciation ! L'articulation et le rythme sont très nets et naturels.";
    } else if (overallScore >= 75) {
      feedback = "Très bonne prestation. Quelques légères imprécisions phonétiques, mais l'ensemble est fluide et compréhensible.";
    } else if (overallScore >= 50) {
      feedback = "Compréhensible avec un peu d'effort. Portez une attention particulière aux syllabes colorées en orange et en rouge.";
    } else {
      feedback = "Prononciation à retravailler. Écoutez le modèle audio à vitesse normale ou ralentie, puis répétez mot à mot.";
    }

    // Save submission log
    try {
      await db.speakingSubmission.create({
        data: {
          kind: "pronunciation_test",
          transcript: body.transcript,
          durationSec: Math.round(body.durationSec),
          score: overallScore,
          estimatedCefr: overallScore >= 85 ? "C1" : overallScore >= 70 ? "B2" : overallScore >= 50 ? "B1" : "A2",
          feedbackJson: JSON.stringify({
            accuracyScore,
            completionScore,
            soundTarget: body.soundTarget,
            alignments,
            feedback,
          }),
        },
      });
    } catch (saveErr) {
      console.warn("[Save Pronunciation Submission Warning]", saveErr);
    }

    return Response.json({
      success: true,
      score: overallScore,
      accuracyScore,
      completionScore,
      alignments,
      feedback,
      wordsCorrect: correctCount,
      wordsApproximate: approxCount,
      wordsTotal,
    });
  } catch (error) {
    console.error("[Pronounce Alignment Error]", error);
    return failure(error);
  }
}
