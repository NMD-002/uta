// Line timings from LRC text, the "[01:23.45] lyric line" format LRCLIB uses for synced lyrics

export type LrcLine = { ms: number; text: string };

export function parseLrc(lrc: string): LrcLine[] {
  const out: LrcLine[] = [];
  for (const raw of lrc.split("\n")) {
    const stamps = [...raw.matchAll(/\[(\d+):(\d+(?:\.\d+)?)\]/g)];
    if (!stamps.length) continue;
    const text = raw.replace(/\[[^\]]*\]/g, "").trim();
    for (const s of stamps) {
      out.push({ ms: Math.round((Number(s[1]) * 60 + Number(s[2])) * 1000), text });
    }
  }
  return out.sort((a, b) => a.ms - b.ms);
}

// Ignore spacing and punctuation differences between the plain and synced versions
const norm = (s: string) => s.replace(/[\s　、。，,.!?！？「」『』()（）・…~〜]/g, "").toLowerCase();

// Walk through the lyric lines in order and give each the time of the next synced line with the same text.
// Looking only a few lines ahead skips empty "instrumental" stamps without jumping to a later repeat.
export function matchTimings(lines: string[], lrc: LrcLine[]): (number | undefined)[] {
  let from = 0;
  return lines.map((line) => {
    const target = norm(line);
    for (let i = from; i < lrc.length && i < from + 8; i++) {
      if (norm(lrc[i].text) === target) {
        from = i + 1;
        return lrc[i].ms;
      }
    }
    return undefined;
  });
}
