import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Song } from "./types";

// Where processed songs are saved.
// With an Upstash Redis database set up (the Upstash integration on Vercel adds KV_REST_API_URL and
// KV_REST_API_TOKEN), songs go there, so they survive on hosts whose files are wiped between requests.
// Without one, they stay as JSON files in data/songs, which is fine on your own computer.
const url = process.env.UPSTASH_REDIS_REST_URL ?? process.env.KV_REST_API_URL;
const token = process.env.UPSTASH_REDIS_REST_TOKEN ?? process.env.KV_REST_API_TOKEN;
const dir = path.join(process.cwd(), "data", "songs");

const safeId = (id: string) => id.replace(/\W/g, "");

// One Redis command over Upstash's REST API, e.g. ["GET", "song:123"]
async function redis(command: string[]) {
  const res = await fetch(url!, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify(command),
    cache: "no-store",
  });
  const body = (await res.json()) as { result?: unknown; error?: string };
  if (!res.ok || body.error) throw new Error(`Song database: ${body.error ?? res.status}`);
  return body.result;
}

export const usingDatabase = Boolean(url && token);

export async function loadSong(id: string): Promise<Song | null> {
  if (usingDatabase) {
    try {
      const saved = await redis(["GET", `song:${safeId(id)}`]);
      return typeof saved === "string" ? (JSON.parse(saved) as Song) : null;
    } catch (e) {
      // Next.js stopping a render early is not a database problem: let it through
      if ((e as { digest?: string })?.digest) throw e;
      console.error("Couldn't read the song database:", e);
      return null;
    }
  }
  try {
    return JSON.parse(await readFile(path.join(dir, `${safeId(id)}.json`), "utf8")) as Song;
  } catch {
    return null; // not saved yet
  }
}

// A failed save is logged rather than thrown, so the song still shows; it is just processed again next time
export async function saveSong(song: Song) {
  try {
    if (usingDatabase) {
      await redis(["SET", `song:${safeId(song.id)}`, JSON.stringify(song)]);
      return;
    }
    await mkdir(dir, { recursive: true });
    await writeFile(path.join(dir, `${safeId(song.id)}.json`), JSON.stringify(song, null, 2));
  } catch (e) {
    console.error(
      process.env.VERCEL && !usingDatabase
        ? "Song not saved: Vercel can't write files. Connect Upstash Redis (KV_REST_API_URL / KV_REST_API_TOKEN) and redeploy."
        : "Song not saved:",
      e,
    );
  }
}
