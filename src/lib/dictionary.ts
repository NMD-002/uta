import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Meaning } from "./types";

let dict: Promise<Record<string, Meaning[]>> | null = null;

// Loads data/dict.json once; an empty dictionary if you haven't built it yet
function load() {
  dict ??= readFile(path.join(process.cwd(), "data", "dict.json"), "utf8")
    .then((text) => JSON.parse(text) as Record<string, Meaning[]>)
    .catch(() => ({}));
  return dict;
}

export async function lookup(...forms: string[]): Promise<Meaning[]> {
  const d = await load();
  for (const form of forms) {
    if (form && d[form]) return d[form];
  }
  return [];
}
