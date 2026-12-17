// Copies the songs saved in data/songs into the Upstash Redis database, so they don't need processing
// (and translating) again after you deploy.
// Run: node --env-file=.env.local scripts/upload-songs.mjs
import { readdir, readFile } from "node:fs/promises";
import path from "node:path";

const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
if (!url || !token) {
  console.error("Add KV_REST_API_URL and KV_REST_API_TOKEN to .env.local first.");
  process.exit(1);
}

const dir = path.join(process.cwd(), "data", "songs");
const files = (await readdir(dir)).filter((f) => f.endsWith(".json"));
for (const f of files) {
  const song = JSON.parse(await readFile(path.join(dir, f), "utf8"));
  const res = await fetch(url, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(["SET", `song:${String(song.id).replace(/\W/g, "")}`, JSON.stringify(song)]),
  });
  console.log(res.ok ? "uploaded" : `failed (${res.status})`, song.title, "-", song.artist);
}
