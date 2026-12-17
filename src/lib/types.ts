export type Match = { id: string; title: string; artist: string; artwork?: string };

export type Meaning = { reading: string; meanings: string[] };

export type Word = {
  surface: string;                          // as written in the lyric, e.g. 歩いて
  base: string;                             // dictionary form, e.g. 歩く
  reading: string;                          // hiragana, e.g. あるいて
  pos: string;                              // part of speech in English
  parts: { text: string; rt?: string }[];   // for furigana: 歩(ある) + いて
  entries: Meaning[];                       // dictionary matches, may be empty
  romaji?: string;                          // this word in romaji, e.g. aruite
};

// A piece of the English translation and the Japanese word (index into words) it comes from
export type Piece = { text: string; word: number | null };

export type Line = {
  jp: string;       // original line
  words: Word[];    // tappable words with furigana
  romaji: string;
  en: string;
  pieces: Piece[];  // en split up for colour coding
  startMs?: number; // when this line starts in the song, if synced lyrics were found
};

export type Section = { label: string; lines: Line[] };

// Where the lyrics came from, and what a licensed provider asks you to show with them
export type LyricsInfo = {
  source: "local" | "lrclib" | "musixmatch" | "demo";
  synced?: boolean;         // time-synced lyrics are available (LRCLIB)
  partial?: boolean;        // free Musixmatch plan: only part of the song
  copyright?: string;       // must be shown next to the lyrics
  trackingScript?: string;  // Musixmatch asks you to load this where lyrics are shown
  trackingPixel?: string;
};

export type Song = {
  id: string;
  title: string;
  artist: string;
  lyrics: LyricsInfo;
  videoId?: string;         // YouTube video found by search, if any
  version: number;          // bumped when the saved format changes, so old songs are processed again
  sections: Section[];
};
