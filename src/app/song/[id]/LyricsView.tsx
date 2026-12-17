"use client";

import Link from "next/link";
import Script from "next/script";
import { useEffect, useMemo, useRef, useState } from "react";
import type { Line, Song, Word } from "@/lib/types";
import WordCard from "./WordCard";
import YouTubePlayer, { type PlayerHandle } from "./YouTubePlayer";

const LAYERS = [
  ["furigana", "Furigana"],
  ["romaji", "Romaji"],
  ["en", "English"],
  ["colors", "Colours"],
] as const;

// Gives each Japanese word that has a match in the English its own colour, left to right
function wordColors(line: Line) {
  const used = [...new Set(line.pieces.map((p) => p.word).filter((w) => w !== null))].sort((a, b) => a - b);
  return new Map(used.map((w, i) => [w, `var(--w${i % 6})`]));
}

// Romaji per word; songs saved before words had their own romaji fall back to the line split on spaces
function romajiWords(line: Line) {
  if (line.words.every((w) => w.romaji !== undefined)) return line.words.map((w) => w.romaji ?? "");
  const split = line.romaji.split(" ");
  return split.length === line.words.length ? split : [line.romaji];
}

// Roughly how many beats (morae) a word takes to sing: one per kana, small ゃゅょ join the kana before them
const SMALL_KANA = /[ゃゅょぁぃぅぇぉゎャュョァィゥェォヮ]/g;
function morae(w: Word) {
  const r = w.reading || w.surface;
  const kana = r.replace(SMALL_KANA, "").match(/[\u3040-\u30ff\u4e00-\u9fff]/g)?.length ?? 0;
  const latin = r.match(/[aeiouy]+/gi)?.length ?? 0; // English words: one beat per vowel group
  return kana + latin;
}

// The longest a beat can take, so a line before a long instrumental gap isn't stretched over the whole gap
const MAX_MS_PER_MORA = 450;

// Estimates which word is being sung, by sharing the line's time between its words by length.
// LRCLIB only times whole lines, so this is a guess; returns -1 before or after the singing.
function wordAt(line: Line, elapsedMs: number, lineMs: number) {
  const weights = line.words.map(morae);
  const total = weights.reduce((a, b) => a + b, 0);
  if (total === 0 || elapsedMs < 0) return -1;
  const singMs = Math.min(lineMs, total * MAX_MS_PER_MORA);
  let end = 0;
  for (let k = 0; k < weights.length; k++) {
    end += (weights[k] / total) * singMs;
    if (weights[k] > 0 && elapsedMs < end) return k;
  }
  return -1;
}

export default function LyricsView({ song, videoId }: { song: Song; videoId?: string }) {
  const [show, setShow] = useState({ furigana: true, romaji: true, en: true, colors: true });
  // The tapped word, plus its romaji (older saved songs keep romaji only on the line)
  const [selected, setSelected] = useState<{ word: Word; romaji: string } | null>(null);

  // Playback: where the video is, a manual offset for videos with a longer intro, and auto-scroll
  const player = useRef<PlayerHandle | null>(null);
  const [nowMs, setNowMs] = useState(0);
  const [offsetMs, setOffsetMs] = useState(0);
  const [follow, setFollow] = useState(true);
  const [playing, setPlaying] = useState(false);
  const [blocked, setBlocked] = useState<number | null>(null); // YouTube error code when the video won't play here

  // Every timed line, in song order, so the current one can be found quickly
  const timed = useMemo(
    () =>
      song.sections.flatMap((section, i) =>
        section.lines.flatMap((line, j) =>
          line.startMs === undefined ? [] : [{ key: `${i}-${j}`, ms: line.startMs, line }],
        ),
      ),
    [song],
  );
  const hasTimings = timed.length > 0;

  // The current line is the last one that has started; offset shifts the lyrics against the video
  const songMs = nowMs - offsetMs;
  const activeIndex = videoId && nowMs > 0 ? timed.findLastIndex((t) => t.ms <= songMs) : -1;
  const active = activeIndex >= 0 ? timed[activeIndex].key : undefined;

  // The word being sung in the current line: the line lasts until the next one starts
  const singing = (() => {
    if (activeIndex < 0) return -1;
    const t = timed[activeIndex];
    const next = timed[activeIndex + 1]?.ms ?? Infinity;
    return wordAt(t.line, songMs - t.ms, next - t.ms);
  })();

  // Jumps to the line before or after the current one (the first line if nothing is playing yet)
  const jump = (step: number) => {
    const target = timed[activeIndex < 0 ? 0 : activeIndex + step];
    if (target) player.current?.seek(target.ms + offsetMs);
  };

  useEffect(() => {
    if (active && follow) {
      document.getElementById(`line-${active}`)?.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [active, follow]);

  return (
    <main className={`mx-auto min-h-dvh w-full max-w-md bg-paper p-4 text-ink ${videoId ? "pb-32 xl:pb-32" : ""} md:max-w-2xl xl:grid xl:max-w-6xl xl:grid-cols-[220px_1fr] xl:gap-x-10 xl:px-8 xl:pt-12`}>
      <header className="xl:col-span-2">
        {/* Back to the search page */}
        <Link
          href="/"
          className="mb-3 inline-flex items-center gap-1 rounded-full border border-line bg-card px-3 py-1 text-sm text-ink hover:border-accent xl:mb-6 xl:text-base"
        >
          <span aria-hidden="true">←</span> Back to search
        </Link>
        <h1 className="text-xl font-bold xl:text-4xl">{song.title}</h1>
        <p className="text-muted xl:text-lg">{song.artist}</p>

        <div className="mt-3 flex gap-2 xl:mt-6">
          {LAYERS.map(([key, label]) => (
            <button
              key={key}
              onClick={() => setShow((s) => ({ ...s, [key]: !s[key] }))}
              className={`rounded-full border px-3 py-1 text-sm xl:px-4 xl:text-base ${
                show[key]
                  ? "border-indigo bg-indigo text-on-accent"
                  : "border-line bg-card text-ink"
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </header>

      {/* The song's video, with controls for keeping the lyrics in step */}
      <section className="mt-4 xl:col-span-2 xl:mt-8 xl:max-w-2xl">
        {videoId ? (
          <>
            <YouTubePlayer videoId={videoId} onTime={setNowMs} onPlaying={setPlaying} onBlocked={setBlocked} handleRef={player} />
            {blocked !== null && (
              <p className="mt-2 text-sm text-muted">
                YouTube won&apos;t play this video inside the app (error {blocked}).{" "}
                <a href={`https://www.youtube.com/watch?v=${videoId}`} target="_blank" rel="noreferrer" className="text-accent underline">
                  Open it on YouTube
                </a>
              </p>
            )}
            {!hasTimings && (
              <p className="mt-2 text-sm text-muted">No line timings for this song, so the lyrics won&apos;t follow the video.</p>
            )}
          </>
        ) : (
          <p className="text-sm text-muted">
            To play this song here, search for it with its YouTube link, or add a YouTube API key so videos are found automatically.
          </p>
        )}
      </section>

      {/* Jump links: a scrolling row on phones, a sticky sidebar on large screens */}
      <nav className="sticky top-0 mt-4 flex gap-2 overflow-x-auto bg-paper py-2 xl:top-8 xl:mt-8 xl:flex-col xl:self-start xl:overflow-visible">
        {song.sections.map((s, i) => (
          <a
            key={i}
            href={`#section-${i}`}
            className="whitespace-nowrap rounded-lg border border-line bg-card px-3 py-2 text-left text-sm text-ink xl:text-base"
          >
            {s.label}
          </a>
        ))}
      </nav>

      <div className="mt-2 space-y-8 xl:mt-8 xl:space-y-12">
        {song.sections.map((section, i) => (
          // The scroll margin keeps headings clear of the sticky jump links
          <section
            key={i}
            id={`section-${i}`}
            className="scroll-mt-16 xl:scroll-mt-8"
          >
            <h2 className="text-lg font-bold xl:text-2xl">{section.label}</h2>
            <ol className="mt-3 space-y-4">
              {section.lines.map((line, j) => {
                const colors = show.colors ? wordColors(line) : new Map<number, string>();
                const sung = active === `${i}-${j}` ? singing : -1;
                return (
                // On large screens the Japanese sits left and the reading aids sit right
                <li
                  key={j}
                  id={`line-${i}-${j}`}
                  className={`relative rounded-xl border bg-card p-4 transition-colors xl:grid xl:grid-cols-2 xl:items-center xl:gap-8 xl:p-6 ${
                    active === `${i}-${j}` ? "border-accent ring-2 ring-accent/40" : "border-line"
                  }`}
                >
                  {/* The line being sung pauses or resumes the song; any other line jumps to it */}
                  {videoId && line.startMs !== undefined && (() => {
                    const current = active === `${i}-${j}`;
                    const pause = current && playing;
                    return (
                      <button
                        onClick={() => {
                          if (pause) player.current?.pause();
                          else if (current) player.current?.play();
                          else player.current?.seek(line.startMs! + offsetMs);
                        }}
                        aria-label={pause ? "Pause" : current ? "Resume" : "Play from this line"}
                        className={`absolute right-2 top-2 rounded-full border px-2 py-0.5 text-xs hover:border-accent ${
                          current ? "border-accent bg-accent text-on-accent" : "border-line bg-paper text-ink"
                        }`}
                      >
                        {pause ? "❚❚" : "▶"}
                      </button>
                    );
                  })()}
                  {/* Each word is a button: tap it to open its meaning */}
                  <p className="text-lg leading-loose xl:text-2xl">
                    {line.words.map((w, k2) => (
                      <button
                        key={k2}
                        onClick={() => setSelected({ word: w, romaji: w.romaji ?? romajiWords(line)[k2] ?? "" })}
                        style={{ color: colors.get(k2) }}
                        className={`rounded px-0.5 transition-colors duration-150 hover:bg-paper ${
                          k2 === sung
                            ? "bg-accent/20 ring-1 ring-accent"
                            : selected?.word === w
                              ? "bg-accent/15 underline decoration-accent"
                              : ""
                        }`}
                      >
                        {w.parts.map((p, k) =>
                          p.rt && show.furigana ? (
                            <ruby key={k}>
                              {p.text}
                              <rt>{p.rt}</rt>
                            </ruby>
                          ) : (
                            <span key={k}>{p.text}</span>
                          ),
                        )}
                      </button>
                    ))}
                  </p>
                  <div>
                    {show.romaji && (
                      <p className="text-sm text-muted xl:text-base">
                        {/* Romaji word by word, in the same colour as its Japanese word */}
                        {romajiWords(line).map((r, k) => (
                          <span key={k} style={{ color: colors.get(k) }}>
                            {k > 0 && " "}
                            <span className={k === sung ? "rounded bg-accent/20 font-semibold" : ""}>{r}</span>
                          </span>
                        ))}
                      </p>
                    )}
                    {show.en && (
                      <p className="mt-1 text-sm text-ink xl:text-lg">
                        {/* Each English piece takes the colour of the Japanese word it translates */}
                        {line.pieces.map((p, k) => (
                          <span
                            key={k}
                            style={{ color: p.word !== null ? colors.get(p.word) : undefined }}
                            className={`${p.word !== null && colors.has(p.word) ? "font-medium" : ""} ${
                              p.word !== null && p.word === sung ? "underline decoration-accent decoration-2" : ""
                            }`}
                          >
                            {p.text}
                          </span>
                        ))}
                      </p>
                    )}
                  </div>
                </li>
                );
              })}
            </ol>
          </section>
        ))}
      </div>

      {/* Where the lyrics came from; a licensed provider requires its copyright line */}
      <div className="mt-8 space-y-1 text-xs text-muted xl:col-start-2">
        {song.lyrics.source === "demo" && <p>Sample lyrics: no lyrics were found for this song.</p>}
        {song.lyrics.partial && (
          <p>Preview only: the free Musixmatch plan shows part of the song.</p>
        )}
        {song.lyrics.copyright && <p>{song.lyrics.copyright}</p>}
        {song.lyrics.source === "musixmatch" && <p>Lyrics powered by Musixmatch.</p>}
        {song.lyrics.source === "lrclib" && <p>Lyrics from LRCLIB, a community-run lyrics database.</p>}
      </div>
      {song.lyrics.trackingScript && <Script src={song.lyrics.trackingScript} strategy="afterInteractive" />}
      {song.lyrics.trackingPixel && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={song.lyrics.trackingPixel} alt="" width={1} height={1} className="hidden" />
      )}

      <p className="mt-2 text-xs text-muted xl:col-start-2">
        Word meanings from JMdict by the Electronic Dictionary Research and
        Development Group, CC BY-SA 4.0.
      </p>

      {/* Playback controls stay fixed at the bottom of the screen, however far down the lyrics you are */}
      {videoId && (
        <div className="fixed inset-x-0 bottom-0 z-10 border-t border-line bg-card/95 pb-[env(safe-area-inset-bottom)] text-ink shadow-[0_-4px_16px_rgba(0,0,0,0.08)] backdrop-blur">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-4 gap-y-2 px-4 py-3 text-sm">
            <div className="flex items-center gap-2">
              {hasTimings && (
                <button onClick={() => jump(-1)} aria-label="Previous line" className="grid size-10 place-items-center rounded-full border border-line bg-paper hover:border-accent">
                  ⏮
                </button>
              )}
              <button
                onClick={() => (playing ? player.current?.pause() : player.current?.play())}
                aria-label={playing ? "Pause" : "Play"}
                className="grid size-12 place-items-center rounded-full bg-accent text-lg text-on-accent"
              >
                {playing ? "❚❚" : "▶"}
              </button>
              {hasTimings && (
                <button onClick={() => jump(1)} aria-label="Next line" className="grid size-10 place-items-center rounded-full border border-line bg-paper hover:border-accent">
                  ⏭
                </button>
              )}
              <span className="ml-1 w-12 tabular-nums text-muted">
                {Math.floor(nowMs / 60000)}:{String(Math.floor(nowMs / 1000) % 60).padStart(2, "0")}
              </span>
            </div>
            {hasTimings && (
              <div className="flex items-center gap-2">
                <button
                  onClick={() => setFollow((f) => !f)}
                  className={`rounded-full border px-3 py-1 ${follow ? "border-indigo bg-indigo text-on-accent" : "border-line bg-paper text-ink"}`}
                >
                  Follow
                </button>
                {/* Shifts the lyrics against the video, for videos with a longer intro */}
                <button onClick={() => setOffsetMs((o) => o - 500)} className="rounded-full border border-line bg-paper px-2 py-1" aria-label="Show lyrics earlier">
                  −0.5
                </button>
                <span className="w-10 text-center tabular-nums" title="Lyrics timing">
                  {(offsetMs / 1000).toFixed(1)}s
                </span>
                <button onClick={() => setOffsetMs((o) => o + 500)} className="rounded-full border border-line bg-paper px-2 py-1" aria-label="Show lyrics later">
                  +0.5
                </button>
              </div>
            )}
          </div>
        </div>
      )}

      {/* The card only appears once a word has been tapped */}
      {selected && (
        <WordCard word={selected.word} romaji={selected.romaji} onClose={() => setSelected(null)} />
      )}
    </main>
  );
}
