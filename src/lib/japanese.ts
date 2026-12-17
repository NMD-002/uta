import Kuroshiro from "kuroshiro";
import KuromojiAnalyzer from "kuroshiro-analyzer-kuromoji";
import path from "node:path";
import { lookup } from "./dictionary";
import type { Word } from "./types";

type Token = {
  surface_form: string;
  pos: string;
  pos_detail_1: string;
  basic_form: string;
  reading?: string;
};

let ready: Promise<{ kuroshiro: Kuroshiro; analyzer: KuromojiAnalyzer }> | null = null;

function getTools() {
  ready ??= (async () => {
    const kuroshiro = new Kuroshiro();
    const analyzer = new KuromojiAnalyzer({
      dictPath: path.join(process.cwd(), "node_modules/kuromoji/dict"),
    });
    await kuroshiro.init(analyzer);
    return { kuroshiro, analyzer };
  })();
  return ready;
}

const POS: Record<string, string> = {
  名詞: "noun", 動詞: "verb", 形容詞: "i-adjective", 副詞: "adverb", 助詞: "particle",
  助動詞: "auxiliary verb", 連体詞: "pre-noun adjective", 接続詞: "conjunction",
  感動詞: "interjection", 接頭詞: "prefix", 記号: "symbol",
};

const hasKanji = (s: string) => /[一-龯㐀-䶿々]/.test(s);
const toHiragana = (s: string) => s.replace(/[ァ-ヶ]/g, (c) => String.fromCharCode(c.charCodeAt(0) - 0x60));

// 差し込む + さしこむ -> 差(さ) し 込(こ) む, so readings sit only over the kanji
function splitFurigana(surface: string, reading: string): Word["parts"] {
  if (!hasKanji(surface) || !reading) return [{ text: surface }];
  const runs = surface.match(/[一-龯㐀-䶿々]+|[^一-龯㐀-䶿々]+/g) ?? [surface];
  const pattern = runs.map((r) => (hasKanji(r) ? "(.+?)" : `(${r.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")})`)).join("");
  const m = new RegExp(`^${pattern}$`).exec(reading);
  if (!m) return [{ text: surface, rt: reading }];
  return runs.map((r, i) => (hasKanji(r) ? { text: r, rt: m[i + 1] } : { text: r }));
}

// kuromoji splits 歩いて into 歩い + て; join verb endings back onto their verb
function joinsPrevious(t: Token, prev?: Token) {
  if (!prev || !["動詞", "形容詞", "助動詞"].includes(prev.pos)) return false;
  return t.pos === "助動詞" || (t.pos === "助詞" && t.pos_detail_1 === "接続助詞") ||
    (t.pos === "動詞" && ["非自立", "接尾"].includes(t.pos_detail_1));
}

// Romaji from the same reading the furigana uses, so the two always agree.
// (Converting the word again on its own could read its kanji differently, e.g. 今日 as konnichi.)
const SPOKEN_PARTICLES: Record<string, string> = { は: "wa", へ: "e", を: "o" };
export function romajiFor(w: Pick<Word, "surface" | "reading" | "pos">) {
  if (w.pos === "particle" && SPOKEN_PARTICLES[w.surface]) return SPOKEN_PARTICLES[w.surface];
  return Kuroshiro.Util.kanaToRomaji(w.reading || w.surface, "hepburn");
}

export async function annotate(line: string) {
  const { analyzer } = await getTools();
  const tokens = (await analyzer.parse(line)) as Token[];

  const groups: Token[][] = [];
  tokens.forEach((t, i) => {
    if (joinsPrevious(t, tokens[i - 1]) && groups.length) groups[groups.length - 1].push(t);
    else groups.push([t]);
  });

  const words: Word[] = [];
  for (const g of groups) {
    const surface = g.map((t) => t.surface_form).join("");
    const reading = toHiragana(g.map((t) => t.reading ?? t.surface_form).join(""));
    const base = g[0].basic_form === "*" ? g[0].surface_form : g[0].basic_form;
    words.push({
      surface,
      base,
      reading,
      pos: POS[g[0].pos] ?? g[0].pos,
      parts: splitFurigana(surface, reading),
      entries: g[0].pos === "記号" ? [] : await lookup(base, surface, reading),
    });
  }

  // Romaji word by word, so 歩いて reads "aruite" rather than "arui te"
  for (const w of words) w.romaji = romajiFor(w);

  return { words, romaji: words.map((w) => w.romaji).join(" ") };
}
