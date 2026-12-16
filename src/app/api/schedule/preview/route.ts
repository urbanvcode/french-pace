// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { withAIQueue } from "@/lib/ai/request-queue";
import { generateFullCurriculum } from "@/lib/ai/curriculum-generator";
import { plannerPreview, localDate } from "@/lib/schedule/planner";
import { failure, jsonBody } from "@/lib/http";
import { z } from "zod";
import { generate, providers } from "@/lib/ai/client";
import { parseJson } from "@/lib/schemas";
import {
  previewRoadmapPrompt,
  estimateHours,
  calculateTimeline,
  generateRoadmapHeuristic,
  type PreviewRoadmapConfig,
  type SubLevel,
} from "@/lib/ai/schedule-prompt";

const sublevelEnum = z.enum(["start", "mid", "full"]);
const priorityEnum = z.enum([
  "oral",
  "listening",
  "writing",
  "grammar",
  "vocabulary",
  "balanced",
]);

async function queuedPOST(req: Request) {
  try {
    const b = z
      .object({
        track: z.enum(["learning", "exam"]).default("learning"),
        currentLevel: z.string().default("A2"),
        currentSubLevel: sublevelEnum.optional().default("mid"),
        targetLevel: z.string().default("B2"),
        targetSubLevel: sublevelEnum.optional().default("full"),
        hoursPerDay: z.number().positive().default(2),
        planMode: z.enum(["pace", "goal", "open"]).default("pace"),
        creditedMinutes: z.number().min(0).optional(),
        catchUp: z.boolean().optional(),
        startDate: z.string().optional(),
        endDate: z.string().optional(),
        examType: z.string().optional(),
        priorityFocus: priorityEnum.optional().default("balanced"),
        weeklyRhythm: z.number().int().min(1).max(7).optional().default(6),
        selectedWeekdays: z
          .array(z.number().int().min(1).max(7))
          .min(1)
          .max(7)
          .optional(),
        thematicFocus: z.array(z.string()).optional().default([]),
        provider: z.enum(providers).default("manual"),
        response: z.string().max(500000).optional(),
      })
      .parse(await jsonBody(req));

    const config: PreviewRoadmapConfig = {
      track: b.track,
      currentLevel: b.currentLevel,
      currentSubLevel: b.currentSubLevel as SubLevel,
      targetLevel: b.targetLevel,
      targetSubLevel: b.targetSubLevel as SubLevel,
      hoursPerDay: b.hoursPerDay,
      planMode: b.planMode === "goal" ? "goal" : "pace",
      startDate: b.startDate,
      endDate: b.endDate,
      examType: b.examType,
      priorityFocus: b.priorityFocus as any,
      weeklyRhythm: b.weeklyRhythm,
      thematicFocus: b.thematicFocus,
    };

    const totalHours = estimateHours(b.currentLevel, b.targetLevel);
    const timeline = plannerPreview({
      ...b,
      startDate: b.startDate || localDate(),
    });
    config.weeklyRhythm = timeline.selectedWeekdays.length;
    config.hoursPerDay = timeline.requiredHoursPerDay;
    const sampleDays = generateFullCurriculum({
      ...config,
      startDate: b.startDate || localDate(),
      hoursPerDay: timeline.dailyMinutes / 60,
      totalDays: Math.min(14, timeline.calendarDays),
      selectedWeekdays: timeline.selectedWeekdays,
      sessionMinutes: Object.fromEntries(
        timeline.sessions.map((session) => [session.dateKey, session.minutes]),
      ),
    });
    const sample = sampleDays.find((day) => !day.isRestDay);
    const prompt = previewRoadmapPrompt(config);

    // If manual mode without pre-supplied response:
    if (b.provider === "manual" && !b.response) {
      const heuristic = generateRoadmapHeuristic(config);
      return Response.json({
        ...heuristic,
        planning: timeline,
        sample,
        prompt,
      });
    }

    try {
      const raw =
        b.response ??
        (await generate(b.provider, prompt, { feature: "course-plan-preview", task: "schedule-analysis" }));
      const parsed = parseJson(raw);
      if (parsed && parsed.pillars && parsed.phases) {
        return Response.json({
          ...parsed,
          planning: timeline,
          sample,
          totalHours,
          warning: timeline.warning,
          feasibility: generateRoadmapHeuristic(config).feasibility,
          prompt,
        });
      }
    } catch {
      // Fallback cleanly to heuristic
    }

    const fallback = generateRoadmapHeuristic(config);
    return Response.json({
      ...fallback,
      planning: timeline,
      sample,
      prompt,
    });
  } catch (e) {
    return failure(e);
  }
}

export const POST = withAIQueue("Programme d’apprentissage", queuedPOST);
