import { readFile } from "fs/promises";
import path from "path";
import type { LyricsInfo } from "./types";

const dir = path.join(process.cwd(), "data", "lyrics");

export type LyricsResult = { text: string; lrc?: string } & LyricsInfo;

// Where lyrics come from, in order:
// 1. your own file in data/lyrics/<id>.txt
// 2. LRCLIB, a free community lyrics database (no key needed)
// 3. Musixmatch, when MUSIXMATCH_API_KEY is set in .env.local
// 4. the demo song, so the app still works with nothing set up
export async function getLyrics(id: string, title: string, artist: string): Promise<LyricsResult> {
  try {
    return { text: await readFile(path.join(dir, `${id}.txt`), "utf-8"), source: "local" };
  } catch {
    // no local file for this song
  }

  const free = await fromLrclib(title, artist).catch(() => null);
  if (free) return free;

  if (process.env.MUSIXMATCH_API_KEY) {
    const found = await fromMusixmatch(title, artist);
    if (found) return found;
  }

  return { text: await readFile(path.join(dir, "demo.txt"), "utf-8"), source: "demo" };
}

type MusixmatchResponse = {
  message: {
    header: { status_code: number };
    body?: {
      lyrics?: {
        lyrics_body: string;
        lyrics_copyright?: string;
        script_tracking_url?: string;
        pixel_tracking_url?: string;
      };
    };
  };
};

async function fromMusixmatch(title: string, artist: string): Promise<LyricsResult | null> {
  const params = new URLSearchParams({
    q_track: title,
    q_artist: artist,
    apikey: process.env.MUSIXMATCH_API_KEY ?? "",
  });
  const res = await fetch(`https://api.musixmatch.com/ws/1.1/matcher.lyrics.get?${params}`);
  if (!res.ok) return null;

  const data = (await res.json()) as MusixmatchResponse;
  const status = data.message.header.status_code;
  if (status === 401) throw new Error("Musixmatch rejected the API key: check MUSIXMATCH_API_KEY");
  if (status === 402) throw new Error("Musixmatch usage limit reached for today");
  const lyrics = data.message.body?.lyrics;
  if (status !== 200 || !lyrics?.lyrics_body.trim()) return null; // song not found or no lyrics

  // The free plan returns part of the song followed by a "NOT for Commercial use" notice; cut that off
  const marker = lyrics.lyrics_body.indexOf("*******");
  const partial = marker !== -1;
  const text = partial ? lyrics.lyrics_body.slice(0, marker) : lyrics.lyrics_body;

  return {
    text: text.trim(),
    source: "musixmatch",
    partial,
    copyright: lyrics.lyrics_copyright,
    trackingScript: lyrics.script_tracking_url,
    trackingPixel: lyrics.pixel_tracking_url,
  };
}

type LrclibRecord = {
  trackName: string;
  artistName: string;
  instrumental: boolean;
  plainLyrics: string | null;
  syncedLyrics: string | null;
};

// LRCLIB: free and open, but its lyrics are user-submitted, not licensed. Fine for building and personal use.
async function fromLrclib(title: string, artist: string): Promise<LyricsResult | null> {
  const params = new URLSearchParams({ track_name: title, artist_name: artist });
  const res = await fetch(`https://lrclib.net/api/search?${params}`, {
    // LRCLIB asks apps to name themselves; identified clients get a higher rate limit
    headers: { "User-Agent": "Kashi 0.1 (Japanese lyrics learning prototype)" },
  });
  if (!res.ok) return null;

  const results = (await res.json()) as LrclibRecord[];
  // Prefer an exact title match by the same artist, then any result with lyrics
  const withLyrics = results.filter((r) => !r.instrumental && r.plainLyrics?.trim());
  const best =
    withLyrics.find((r) => r.trackName === title && r.artistName === artist) ??
    withLyrics.find((r) => r.trackName === title) ??
    withLyrics[0];
  if (!best?.plainLyrics) return null;

  // Some uploads start with credit lines such as "作词 : 米津玄師"; drop them so they aren't treated as lyrics
  const text = best.plainLyrics
    .split("\n")
    .filter((line) => !/^\s*(作[词詞曲]|[编編]曲|作詞作曲)\s*[:：]/.test(line))
    .join("\n");

  return {
    text: text.trim(),
    source: "lrclib",
    synced: !!best.syncedLyrics,
    lrc: best.syncedLyrics ?? undefined,
  };
}
