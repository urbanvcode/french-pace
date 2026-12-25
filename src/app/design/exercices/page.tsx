// SPDX-License-Identifier: LicenseRef-PolyForm-Noncommercial-1.0.0
import { readFileSync } from "node:fs";
import PageWash from "@/components/ui/PageWash";
import type { Guide } from "@/lib/grammar-guide/format";
import Exercises from "./Exercises";

/** Sample: a lesson's exercises as the third page of its book, on the real « y et en ». Nothing here writes. */
export default function ExercisesSample() {
  const { title, bank, build, uses } = JSON.parse(readFileSync("tests/fixtures/grammar-guide.json", "utf8")) as Guide;
  return <><PageWash skill="grammar" /><Exercises title={title} bank={bank} build={build} uses={uses} /></>;
}
