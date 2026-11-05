import { computeWritingSuggestions } from "../../src/lib/server/writing-suggestion-pipeline";
const types = { word: true, expression: true, construction: true };
for (const b of process.argv.slice(2)) {
  const t = performance.now();
  const r = await computeWritingSuggestions({ before: b, after: "", learned: {}, types }, []);
  console.log(JSON.stringify(b), Math.round(performance.now() - t) + "ms", r.map((x) => `${x.text}(${x.score})`).join(" | "));
}
