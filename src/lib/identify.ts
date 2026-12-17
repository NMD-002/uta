import type { Match } from "./types";

const YT = /(?:youtube\.com\/(?:watch\?v=|shorts\/)|youtu\.be\/)([\w-]{11})/;

export const isYoutubeLink = (s: string) => YT.test(s);

// The 11-character video id from a YouTube link, e.g. dQw4w9WgXcQ
export const youtubeId = (s: string) => YT.exec(s)?.[1];

// Cleans up a youtube title
export function cleanTitle(t: string) {
  return t
    .replace(/[【\[(（][^】\])）]*[】\])）]/g, " ")
    .replace(/\b(official|music video|lyric video|MV|PV)\b/gi, " ")
    .replace(/\s+/g, " ")
    .trim();
}

export async function searchTermFromYoutube(url: string) {
  const res = await fetch(
    `https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`,
  );
  if (!res.ok) {
    throw new Error(
      `YouTube couldn't find that video (${res.status}). Check the link, or search by song name.`,
    );
  }
  const data = (await res.json()) as { title: string; author_name: string };
  const channel = data.author_name.replace(/\s*-\s*Topic$/, "");
  return `${cleanTitle(data.title)} ${channel}`;
}

type ItunesTrack = {
  trackId: number;
  trackName: string;
  artistName: string;
  artworkUrl100: string;
};

export async function searchCatalog(term: string): Promise<Match[]> {
  const url = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=10&country=JP&media=music`;
  const res = await fetch(url);
  if (!res.ok) {
    throw new Error(`Song search is unavailable (iTunes returned ${res.status}). Try again in a minute.`);
  }
  const data = (await res.json()) as { results: ItunesTrack[] };
  return data.results.map((track) => ({
    id: String(track.trackId),
    title: track.trackName,
    artist: track.artistName,
    artwork: track.artworkUrl100,
  }));
}

export async function lookupTrack(id: string): Promise<Match> {
  const url = `https://itunes.apple.com/lookup?id=${encodeURIComponent(id)}&country=JP`;
  const res = await fetch(url).catch(() => null);
  const data = (await res?.json().catch(() => null)) as {
    results: ItunesTrack[];
  } | null;
  const track = data?.results?.[0];
  if (!track) {
    return {
      id,
      title: "Demo Song",
      artist: "Demo Artist",
      artwork: "",
    };
  }
  return {
    id: String(track.trackId),
    title: track.trackName,
    artist: track.artistName,
    artwork: track.artworkUrl100,
  };
}
