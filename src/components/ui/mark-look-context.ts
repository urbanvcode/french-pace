// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
"use client";

import { createContext } from "react";
import type { MarkLookName } from "@/lib/mark-look";

/**
 * Two looks for the shelf's marks, the user's choice in Réglages (lib/mark-look.ts). "lottie", the
 * default, is the colourful set: Perles, Goutte, Onde and Bulle, and the glass of GlassMarks.
 * "drawn" is the ring, the bars and the same drawings in the page's ink.
 */
export const MarkLook = createContext<MarkLookName>("lottie");
