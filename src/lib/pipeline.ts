import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { lookupTrack } from "./identify";
import { annotate, romajiFor } from "./japanese";
import { getLyrics } from "./lyrics";
import { splitSections } from "./sections";
import { matchTimings, parseLrc } from "./timing";
import { translateLines } from "./translate";
import { findVideo } from "./video";
import type { Line, Section, Song } from "./types";

const cacheDir = path.join(process.cwd(), "data", "songs");

// Bump this when the saved song format changes; older saved songs are then processed again
const SONG_VERSION = 3;

export async function getSong(id: string): Promise<Song> {
  const file = path.join(cacheDir, `${id.replace(/\W/g, "")}.json`);
  try {
    const cached = JSON.parse(await readFile(file, "utf8")) as Song;
    // Songs that fell back to the demo lyrics are tried again, in case a lyrics source has them now
    const fellBack = cached.lyrics?.source === "demo" && id !== "demo";
    // Version 2 songs only need their romaji redone from the furigana readings; no new translation needed
    if (cached.version === 2 && !fellBack) {
      for (const line of cached.sections.flatMap((s) => s.lines)) {
        for (const w of line.words) w.romaji = romajiFor(w);
        line.romaji = line.words.map((w) => w.romaji).join(" ");
      }
      cached.version = SONG_VERSION;
      await writeFile(file, JSON.stringify(cached, null, 2));
    }
    if (cached.version === SONG_VERSION && !fellBack) {
      // Saved before a YouTube key was added: look for the video now and save it, without redoing the rest
      if (!cached.videoId && process.env.YOUTUBE_API_KEY) {
        cached.videoId = await findVideo(cached.title, cached.artist);
        if (cached.videoId) await writeFile(file, JSON.stringify(cached, null, 2));
      }
      return cached;
    }
  } catch {
    // not cached yet
  }

  const meta = await lookupTrack(id);
  const { text, lrc, ...lyrics } = await getLyrics(id, meta.title, meta.artist);
  const blocks = splitSections(text);

  // Split every line into words first, so the translation can point at them
  const annotated: { label: string; lines: Omit<Line, "en" | "pieces">[] }[] = [];
  for (const block of blocks) {
    const lines: Omit<Line, "en" | "pieces">[] = [];
    for (const jp of block.lines) lines.push({ jp, ...(await annotate(jp)) });
    annotated.push({ label: block.label, lines });
  }

  const translated = await translateLines(
    meta.title,
    meta.artist,
    annotated.flatMap((b) => b.lines.map((l) => ({ jp: l.jp, words: l.words.map((w) => w.surface) }))),
  );

  // Line start times from the synced lyrics, matched line by line
  const times = lrc ? matchTimings(annotated.flatMap((b) => b.lines.map((l) => l.jp)), parseLrc(lrc)) : [];

  let n = 0;
  const sections: Section[] = annotated.map((b) => ({
    label: b.label,
    lines: b.lines.map((l): Line => {
      const line = { ...l, ...translated[n], startMs: times[n] };
      n++;
      return line;
    }),
  }));

  const videoId = await findVideo(meta.title, meta.artist);

  const song: Song = {
    id,
    title: meta.title,
    artist: meta.artist,
    lyrics,
    videoId,
    version: SONG_VERSION,
    sections,
  };
  await mkdir(cacheDir, { recursive: true });
  await writeFile(file, JSON.stringify(song, null, 2));
  return song;
}
