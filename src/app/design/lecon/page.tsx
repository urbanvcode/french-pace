// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import PageWash from "@/components/ui/PageWash";
import Lesson from "./Lesson";
import type { LessonData } from "./format";
import past from "./plus-que-parfait.json";
import yEn from "./y-en.json";

/** Sample of the new grammar lesson, on two notions that have nothing in common. Nothing here writes. */
export default async function LessonSample({ searchParams }: { searchParams: Promise<{ l?: string }> }) {
  const first = (await searchParams).l === "plus-que-parfait";
  return <><PageWash skill="grammar" /><Lesson key={first ? "past" : "y"} lesson={(first ? past : yEn) as unknown as LessonData} other={first ? ["/design/lecon", "Y et en"] : ["/design/lecon?l=plus-que-parfait", "Plus-que-parfait"]} /></>;
}
