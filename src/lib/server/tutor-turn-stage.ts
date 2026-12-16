// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import type { TurnStage } from "@/lib/tutor/client";

/**
 * What each running turn is doing, for the wait line. In memory, on globalThis because each route has
 * its own copy of a module: it means nothing after a restart, and a turn's entry goes when it ends.
 */
const shared = globalThis as typeof globalThis & { tutorTurnStages?: Map<string, TurnStage> };
const stages = (shared.tutorTurnStages ??= new Map<string, TurnStage>());

export const setTurnStage = (turnId: string, stage: TurnStage) => void stages.set(turnId, stage);
export const clearTurnStage = (turnId: string) => void stages.delete(turnId);
export const readTurnStage = (turnId: string) => stages.get(turnId) ?? null;
