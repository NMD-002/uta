// Turns jmdict-simplified's English "common" JSON into a small lookup file.
// Usage: node scripts/build-dict.mjs data/dict-source/jmdict-eng-common-X.json
import { readFileSync, writeFileSync } from "node:fs";

const source = process.argv[2];
if (!source) {
  console.error("Pass the path to the jmdict-eng-common JSON file");
  process.exit(1);
}

const { words } = JSON.parse(readFileSync(source, "utf8"));
const dict = {};

for (const word of words) {
  const reading = word.kana[0]?.text ?? "";
  // Keep the first 3 senses, each as one line of English glosses
  const meanings = word.sense
    .slice(0, 3)
    .map((s) => s.gloss.filter((g) => g.lang === "eng").map((g) => g.text).join("; "))
    .filter(Boolean);
  if (!meanings.length) continue;

  const entry = { reading, meanings };
  // Index the entry under every written form and every reading
  for (const form of [...word.kanji, ...word.kana].map((f) => f.text)) {
    dict[form] ??= [];
    if (dict[form].length < 3) dict[form].push(entry);
  }
}

writeFileSync("data/dict.json", JSON.stringify(dict));
console.log(`Wrote ${Object.keys(dict).length} forms to data/dict.json`);
